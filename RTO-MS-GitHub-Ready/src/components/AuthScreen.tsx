import React, { useEffect, useState } from 'react';
import { Shield, QrCode, Lock, CheckCircle2, AlertCircle, Search, Eye, EyeOff } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api/client.ts';
import type { AdminUser } from '../types.ts';
import { StatusTag } from './ui/StatusTag.tsx';

interface AuthScreenProps {
  onAuthenticated: (admin: AdminUser) => void;
}

interface PublicQrData {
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

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'auth' | 'qr'>('auth');
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Public QR check state
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<PublicQrData | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);

  useEffect(() => {
    apiRequest<{ initialized: boolean; envPasscodeConfigured: boolean }>('/api/auth/status')
      .then((res) => {
        setInitialized(res.initialized);
        setEnvPasscodeConfigured(res.envPasscodeConfigured);
      })
      .catch(() => {
        setInitialized(true);
      });
  }, []);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; admin: AdminUser }>('/api/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify({
          username,
          full_name: fullName,
          email,
          password,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bootstrap failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; admin: AdminUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePublicQrLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrError(null);
    setQrResult(null);
    const cleaned = qrInput.trim().replace(/^RTO(?:-MS)?:/i, '');
    if (!cleaned) {
      setQrError('Enter a vehicle QR token to verify.');
      return;
    }
    setQrLoading(true);
    try {
      const res = await apiRequest<{ publicRecord: PublicQrData }>(`/api/qr/verify/${encodeURIComponent(cleaned)}`);
      setQrResult(res.publicRecord);
    } catch (err) {
      setQrError(err instanceof Error ? err.message : 'Unable to verify QR token.');
    } finally {
      setQrLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
          {/* Left Institutional Panel */}
          <div className="lg:col-span-5 bg-[#0B192C] text-slate-100 p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-600 text-white">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-base font-semibold tracking-tight text-white">RTO Management</div>
                  <div className="text-xs text-slate-400">Regional Transport Office System</div>
                </div>
              </div>

              <h1 className="mt-8 text-2xl font-semibold tracking-tight text-white leading-snug">
                Centralized Transport Administration &amp; Compliance
              </h1>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                Manage applicant registries, learner and permanent driving licence workflows, vehicle registrations, insurance, PUC emissions, traffic violations, and QR verification.
              </p>

              <div className="mt-8 space-y-3 border-t border-slate-800 pt-6 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Role-based officer, inspector, and clerk access</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Centralized records with backup &amp; recovery</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Privacy-safe QR vehicle compliance verification</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Action Panel */}
          <div className="lg:col-span-7 p-8">
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 mb-6 w-fit">
              <button
                type="button"
                onClick={() => setMode('auth')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === 'auth' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Administrator Access
              </button>
              <button
                type="button"
                onClick={() => setMode('qr')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === 'qr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Public QR Verification
              </button>
            </div>

            {mode === 'auth' ? (
              initialized === null ? (
                <div className="py-12 text-center text-sm text-slate-500">Checking system initialization...</div>
              ) : !initialized && !envPasscodeConfigured ? (
                <form onSubmit={handleBootstrap} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">First-Run Super Admin Setup</h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Create the primary administrator account to initialize the system and lock setup access.
                    </p>
                  </div>

                  {error && (
                    <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Admin Username</label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. rto_admin"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Rajesh Deshpande"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Official Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@rtomanagement.local"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Password (min 8 chars)</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full rounded-md border border-slate-300 px-3 py-2 pr-9 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Confirm Password</label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                  >
                    <Lock className="h-4 w-4" />
                    <span>{loading ? 'Creating Super Admin...' : 'Initialize System & Sign In'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Administrator Sign In</h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Enter your assigned RTO officer, inspector, clerk, or administrator credentials.
                    </p>
                  </div>

                  {error && (
                    <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter username"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 pr-9 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                  >
                    <Lock className="h-4 w-4" />
                    <span>{loading ? 'Verifying Credentials...' : 'Sign In to Dashboard'}</span>
                  </button>
                </form>
              )
            ) : (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Public Vehicle QR Compliance Check</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Verify registration validity, insurance status, and PUC emission status using a vehicle QR token. Personal owner details remain private.
                  </p>
                </div>

                <form onSubmit={handlePublicQrLookup} className="flex gap-2">
                  <input
                    type="text"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="Enter QR token (e.g. RTO-QR-...)"
                    className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    disabled={qrLoading}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>{qrLoading ? 'Checking...' : 'Verify'}</span>
                  </button>
                </form>

                {qrError && (
                  <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{qrError}</span>
                  </div>
                )}

                {qrResult && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                      <div>
                        <div className="font-mono text-base font-semibold text-slate-900">{qrResult.registration_number}</div>
                        <div className="text-xs text-slate-600">
                          {qrResult.make_model} · {qrResult.vehicle_type} · {qrResult.fuel_type}
                        </div>
                      </div>
                      <StatusTag status={qrResult.vehicle_status} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-500 block">Registration Validity</span>
                        <span className="font-mono font-medium text-slate-900">{qrResult.registration_validity}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Open Unpaid Fines</span>
                        <span className="font-mono font-medium text-slate-900">
                          {qrResult.unpaid_fines_count} (₹{qrResult.unpaid_fines_amount.toLocaleString('en-IN')})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Insurance Status</span>
                        {qrResult.insurance ? (
                          <div className="mt-0.5 flex items-center gap-2">
                            <StatusTag status={qrResult.insurance.status} />
                            <span className="font-mono text-slate-600">{qrResult.insurance.expiry_date}</span>
                          </div>
                        ) : (
                          <span className="text-slate-600">No record</span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500 block">PUC Emission Status</span>
                        {qrResult.puc ? (
                          <div className="mt-0.5 flex items-center gap-2">
                            <StatusTag status={qrResult.puc.emission_status} />
                            <span className="font-mono text-slate-600">{qrResult.puc.expiry_date}</span>
                          </div>
                        ) : (
                          <span className="text-slate-600">No record</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                      <QrCode className="h-3.5 w-3.5 shrink-0" />
                      <span>{qrResult.privacy_notice}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className="py-4 text-center text-xs text-slate-500">
        RTO Management System
      </footer>
    </div>
  );
}
