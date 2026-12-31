import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { QrCode, Download, RefreshCw, Camera, Upload, Search, ShieldAlert, Ban, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { QrRecord } from '../types.ts';
import { StatusTag } from './ui/StatusTag.tsx';

interface PublicVerifyResult {
  qr_token: string;
  registration_number: string;
  vehicle_type: string;
  make_model: string;
  manufacture_year: number;
  color: string;
  fuel_type: string;
  registration_date: string;
  registration_validity: string;
  vehicle_status: string;
  insurance: { provider_name: string; coverage_type: string; expiry_date: string; status: string } | null;
  puc: { certificate_number: string; expiry_date: string; emission_status: string } | null;
  unpaid_fines_count: number;
  unpaid_fines_amount: number;
  scan_count: number;
  privacy_notice: string;
}

export function QrSystemView({ onToast }: { onToast: (type: 'success' | 'error', text: string) => void }) {
  const [records, setRecords] = useState<QrRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [scanResult, setScanResult] = useState<PublicVerifyResult | null>(null);
  const [scanningCamera, setScanningCamera] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const loadRecords = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ qrRecords: QrRecord[] }>('/api/qr');
      setRecords(res.qrRecords);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load QR codes.';
      setError(msg);
      onToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
    return () => stopCamera();
  }, []);

  const verifyToken = async (rawToken: string) => {
    const cleaned = rawToken.trim().replace(/^RTO(?:-MS)?:/i, '');
    if (!cleaned) {
      onToast('error', 'Enter or scan a valid QR token.');
      return;
    }
    try {
      const res = await apiRequest<{ publicRecord: PublicVerifyResult }>(`/api/qr/verify/${encodeURIComponent(cleaned)}`);
      setScanResult(res.publicRecord);
      setTokenInput(cleaned);
      onToast('success', `Verified vehicle ${res.publicRecord.registration_number}`);
      loadRecords();
    } catch (err) {
      setScanResult(null);
      onToast('error', err instanceof Error ? err.message : 'QR verification failed.');
    }
  };

  const handleRegenerate = async (vehicleId: number, regNo: string) => {
    try {
      await apiRequest(`/api/qr/generate/${vehicleId}`, { method: 'POST' });
      onToast('success', `QR token regenerated for ${regNo}.`);
      loadRecords();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to regenerate QR.');
    }
  };

  const handleToggleStatus = async (qr: QrRecord) => {
    const nextActive = qr.is_active === 1 ? 0 : 1;
    try {
      await apiRequest(`/api/qr/${qr.vehicle_id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextActive }),
      });
      onToast(
        'success',
        `QR reference for ${qr.registration_number} ${nextActive === 1 ? 'activated' : 'revoked'}.`
      );
      loadRecords();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update QR status.');
    }
  };

  const handleDownloadPng = (qr: QrRecord) => {
    const a = document.createElement('a');
    a.href = qr.qr_data_url;
    a.download = `${qr.registration_number}_QR.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          verifyToken(code.data);
        } else {
          onToast('error', 'No readable QR code detected in the uploaded image.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanningCamera(false);
  };

  const startCameraScan = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanningCamera(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          const canvas = document.createElement('canvas');
          const tick = () => {
            const video = videoRef.current;
            if (!video || !streamRef.current) return;
            if (video.readyState === video.HAVE_ENOUGH_DATA) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imgData.data, imgData.width, imgData.height);
                if (decoded && decoded.data) {
                  stopCamera();
                  verifyToken(decoded.data);
                  return;
                }
              }
            }
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      }, 100);
    } catch {
      onToast('error', 'Camera access unavailable. Use QR image upload or manual token lookup.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">QR Code Verification System</h1>
        <p className="mt-1 text-sm text-slate-600">
          Generate, download, and scan vehicle QR references while keeping private applicant details protected.
        </p>
      </div>

      {/* Scanner & Verification Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Scan or Verify QR Reference</h2>

          <div className="flex gap-2">
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste token (e.g. RTO-QR-...)"
              className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => verifyToken(tokenInput)}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Verify</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {!scanningCamera ? (
              <button
                type="button"
                onClick={startCameraScan}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Scan with Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                <span>Stop Camera</span>
              </button>
            )}

            <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload QR Image</span>
              <input type="file" accept="image/*" onChange={handleUploadQrImage} className="hidden" />
            </label>
          </div>

          {scanningCamera && (
            <div className="rounded border border-slate-200 overflow-hidden bg-slate-950">
              <video ref={videoRef} className="w-full max-h-56 object-cover" muted playsInline />
            </div>
          )}

          <div className="flex items-start gap-2 rounded border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
            <ShieldAlert className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
            <span>
              Privacy Safeguard: Public QR lookup displays vehicle specifications, registration validity, insurance, PUC, and open fine counts without exposing owner phone, email, DOB, or address.
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Verification Output</h2>
          {!scanResult ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Scan a QR code, upload a downloaded QR PNG, or click Verify on any vehicle below to inspect its compliance record.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="font-mono text-lg font-bold text-slate-900">{scanResult.registration_number}</div>
                  <div className="text-slate-600">
                    {scanResult.make_model} ({scanResult.manufacture_year}) · {scanResult.vehicle_type} · {scanResult.fuel_type} · {scanResult.color}
                  </div>
                </div>
                <StatusTag status={scanResult.vehicle_status} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <span className="text-slate-500 block">Registered Date</span>
                  <span className="font-mono font-medium text-slate-900">{scanResult.registration_date}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Registration Validity</span>
                  <span className="font-mono font-medium text-slate-900">{scanResult.registration_validity}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Open Unpaid Fines</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {scanResult.unpaid_fines_count} (₹{scanResult.unpaid_fines_amount.toLocaleString('en-IN')})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Insurance Status</span>
                  {scanResult.insurance ? (
                    <div className="mt-1 space-y-1">
                      <StatusTag status={scanResult.insurance.status} />
                      <div className="font-mono text-[11px] text-slate-500">Exp: {scanResult.insurance.expiry_date}</div>
                    </div>
                  ) : (
                    <span className="text-slate-500">None on file</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block">PUC Status</span>
                  {scanResult.puc ? (
                    <div className="mt-1 space-y-1">
                      <StatusTag status={scanResult.puc.emission_status} />
                      <div className="font-mono text-[11px] text-slate-500">Exp: {scanResult.puc.expiry_date}</div>
                    </div>
                  ) : (
                    <span className="text-slate-500">None on file</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block">Total Scans</span>
                  <span className="font-mono font-medium text-slate-900">{scanResult.scan_count}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Vehicle QR Registry */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Registered Vehicle QR Codes</h2>
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">Generating QR matrix...</div>
        ) : error ? (
          <div className="py-8 text-center text-xs">
            <div className="text-red-700 font-medium mb-2">{error}</div>
            <button
              type="button"
              onClick={loadRecords}
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        ) : records.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">No vehicle QR codes generated yet.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {records.map((qr) => (
              <div key={qr.id} className="rounded-md border border-slate-200 p-4 flex items-start gap-4">
                <img
                  src={qr.qr_data_url}
                  alt={`QR code for ${qr.registration_number}`}
                  className={`h-24 w-24 shrink-0 rounded border border-slate-200 bg-white ${qr.is_active === 0 ? 'opacity-40 grayscale' : ''}`}
                />
                <div className="min-w-0 flex-1 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono font-semibold text-slate-900 truncate">{qr.registration_number}</div>
                    <StatusTag status={qr.is_active === 1 ? 'Active' : 'Revoked'} />
                  </div>
                  <div className="text-slate-600 truncate">{qr.make_model}</div>
                  <div className="font-mono text-[10px] text-slate-500 truncate">{qr.qr_token}</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">Scans: {qr.scan_count}</div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => verifyToken(qr.qr_token)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                    >
                      <QrCode className="h-3 w-3" />
                      <span>Verify</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPng(qr)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Download className="h-3 w-3" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegenerate(qr.vehicle_id, qr.registration_number)}
                      title="Rotate QR Token"
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(qr)}
                      title={qr.is_active === 1 ? 'Revoke QR Token' : 'Activate QR Token'}
                      className={`inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium ${
                        qr.is_active === 1
                          ? 'text-red-700 hover:bg-red-50'
                          : 'text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {qr.is_active === 1 ? <Ban className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                      <span>{qr.is_active === 1 ? 'Revoke' : 'Activate'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
