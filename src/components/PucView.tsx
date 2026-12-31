import React, { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, AlertTriangle, Eye } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { PucRecord, Vehicle } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

export function PucView({ onToast }: { onToast: (type: 'success' | 'error', text: string) => void }) {
  const [records, setRecords] = useState<PucRecord[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PucRecord | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [certNo, setCertNo] = useState('');
  const [testingCenter, setTestingCenter] = useState('');
  const [coLevel, setCoLevel] = useState('0.14');
  const [hcLevel, setHcLevel] = useState('45');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10));
  const [emissionStatus, setEmissionStatus] = useState<'Valid' | 'Failed'>('Valid');
  const [detailItem, setDetailItem] = useState<PucRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PucRecord | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);

      const [pucRes, vehRes] = await Promise.all([
        apiRequest<{ pucRecords: PucRecord[] }>(`/api/compliance/puc?${params.toString()}`),
        apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles'),
      ]);
      setRecords(pucRes.pucRecords);
      setVehicles(vehRes.vehicles);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load PUC records.';
      setError(msg);
      onToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadData, 150);
    return () => clearTimeout(t);
  }, [q, statusFilter]);

  const alertCount = records.filter((r) => r.emission_status !== 'Valid').length;

  const openCreate = () => {
    setEditing(null);
    setVehicleId(vehicles[0] ? String(vehicles[0].id) : '');
    setCertNo('');
    setTestingCenter('Indiranagar Emission Bay');
    setCoLevel('0.14');
    setHcLevel('45');
    setIssueDate(new Date().toISOString().slice(0, 10));
    setExpiryDate(new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10));
    setEmissionStatus('Valid');
    setFormOpen(true);
  };

  const openEdit = (r: PucRecord) => {
    setEditing(r);
    setVehicleId(String(r.vehicle_id));
    setCertNo(r.certificate_number);
    setTestingCenter(r.testing_center);
    setCoLevel(String(r.co_level));
    setHcLevel(String(r.hc_level));
    setIssueDate(r.issue_date);
    setExpiryDate(r.expiry_date);
    setEmissionStatus(r.emission_status === 'Failed' ? 'Failed' : 'Valid');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        vehicle_id: Number(vehicleId),
        certificate_number: certNo,
        testing_center: testingCenter,
        co_level: Number(coLevel),
        hc_level: Number(hcLevel),
        issue_date: issueDate,
        expiry_date: expiryDate,
        emission_status: emissionStatus,
      };
      if (editing) {
        await apiRequest(`/api/compliance/puc/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        onToast('success', 'PUC certificate updated.');
      } else {
        await apiRequest('/api/compliance/puc', { method: 'POST', body: JSON.stringify(payload) });
        onToast('success', 'PUC certificate issued.');
      }
      setFormOpen(false);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save PUC record.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/compliance/puc/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'PUC certificate deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">PUC Certificates</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pollution Under Control emission testing logs, certificate history, and expiry monitoring.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Issue PUC Certificate</span>
        </button>
      </div>

      {alertCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              <strong className="font-semibold">{alertCount} PUC record(s)</strong> require renewal or failed emission inspection.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'Expired' ? '' : 'Expired')}
            className="font-medium text-amber-900 underline whitespace-nowrap"
          >
            {statusFilter === 'Expired' ? 'Show All' : 'Filter Expired'}
          </button>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search certificate number, testing center, or registration plate..."
            className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="Valid">Valid</option>
          <option value="Expiring Soon">Expiring Soon</option>
          <option value="Expired">Expired</option>
          <option value="Failed">Failed</option>
        </select>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-5 py-3">Certificate No</th>
                <th className="px-4 py-3">Vehicle &amp; Fuel</th>
                <th className="px-4 py-3">Testing Center</th>
                <th className="px-4 py-3">CO / HC Readings</th>
                <th className="px-4 py-3">Issue → Expiry</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading PUC certificates...</td></tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center">
                    <div className="text-red-700 font-medium mb-2">{error}</div>
                    <button
                      type="button"
                      onClick={loadData}
                      className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">No PUC records found.</td></tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono font-medium text-blue-700 whitespace-nowrap">{r.certificate_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900">{r.registration_number}</div>
                      <div className="text-[11px] text-slate-500">{r.fuel_type} · {r.owner_name}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.testing_center}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      CO: {r.co_level}% · HC: {r.hc_level} ppm
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {r.issue_date} → {r.expiry_date}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusTag status={r.emission_status} /></td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setDetailItem(r)} title="View Certificate" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => openEdit(r)} title="Edit Certificate" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(r)} title="Delete Certificate" className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={formOpen} title={editing ? `Edit PUC · ${editing.certificate_number}` : 'Issue PUC Certificate'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle</label>
              <select required value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.registration_number} — {v.make_model} ({v.fuel_type})</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Certificate Number</label>
              <input type="text" required value={certNo} onChange={(e) => setCertNo(e.target.value.toUpperCase())} placeholder="PUC-2026-400201" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Emission Result</label>
              <select value={emissionStatus} onChange={(e) => setEmissionStatus(e.target.value as 'Valid' | 'Failed')} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Valid">Valid (Passed)</option>
                <option value="Failed">Failed</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Authorized Testing Center</label>
            <input type="text" required value={testingCenter} onChange={(e) => setTestingCenter(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">CO Level (%)</label>
              <input type="number" step="0.01" min={0} required value={coLevel} onChange={(e) => setCoLevel(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">HC Level (ppm)</label>
              <input type="number" step="1" min={0} required value={hcLevel} onChange={(e) => setHcLevel(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Issue Date</label>
              <input type="date" required value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">Save Certificate</button>
          </div>
        </form>
      </Modal>

      {/* View PUC Certificate Modal */}
      <Modal
        open={Boolean(detailItem)}
        title={detailItem ? `PUC Certificate · ${detailItem.certificate_number}` : 'PUC Certificate'}
        onClose={() => setDetailItem(null)}
      >
        {detailItem && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div><span className="text-slate-500 block">Vehicle Plate</span><span className="font-mono font-semibold text-slate-900">{detailItem.registration_number}</span></div>
            <div><span className="text-slate-500 block">Fuel / Model</span><span className="text-slate-900">{detailItem.fuel_type ?? '—'} · {detailItem.make_model ?? '—'}</span></div>
            <div><span className="text-slate-500 block">Registered Owner</span><span className="font-medium text-slate-900">{detailItem.owner_name ?? '—'}</span></div>
            <div><span className="text-slate-500 block">Emission Status</span><StatusTag status={detailItem.emission_status} /></div>
            <div><span className="text-slate-500 block">Testing Center</span><span className="font-medium text-slate-900">{detailItem.testing_center}</span></div>
            <div><span className="text-slate-500 block">Emission Readings</span><span className="font-mono text-slate-900">CO: {detailItem.co_level}% · HC: {detailItem.hc_level} ppm</span></div>
            <div><span className="text-slate-500 block">Issue Date</span><span className="font-mono text-slate-900">{detailItem.issue_date}</span></div>
            <div><span className="text-slate-500 block">Expiry Date</span><span className="font-mono text-slate-900">{detailItem.expiry_date}</span></div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete PUC Certificate"
        message={`Remove certificate ${deleteTarget?.certificate_number} for ${deleteTarget?.registration_number}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
