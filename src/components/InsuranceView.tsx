import React, { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, AlertTriangle, Eye } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { InsuranceRecord, Vehicle } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

export function InsuranceView({ onToast }: { onToast: (type: 'success' | 'error', text: string) => void }) {
  const [records, setRecords] = useState<InsuranceRecord[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InsuranceRecord | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [providerName, setProviderName] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [coverageType, setCoverageType] = useState('Comprehensive');
  const [premiumAmount, setPremiumAmount] = useState('12000');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10));
  const [detailItem, setDetailItem] = useState<InsuranceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InsuranceRecord | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);

      const [insRes, vehRes] = await Promise.all([
        apiRequest<{ insuranceRecords: InsuranceRecord[] }>(`/api/compliance/insurance?${params.toString()}`),
        apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles'),
      ]);
      setRecords(insRes.insuranceRecords);
      setVehicles(vehRes.vehicles);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load insurance records.';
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

  const expiringCount = records.filter((r) => r.status === 'Expiring Soon' || r.status === 'Expired').length;

  const openCreate = () => {
    setEditing(null);
    setVehicleId(vehicles[0] ? String(vehicles[0].id) : '');
    setProviderName('');
    setPolicyNumber('');
    setCoverageType('Comprehensive');
    setPremiumAmount('12000');
    setStartDate(new Date().toISOString().slice(0, 10));
    setExpiryDate(new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10));
    setFormOpen(true);
  };

  const openEdit = (r: InsuranceRecord) => {
    setEditing(r);
    setVehicleId(String(r.vehicle_id));
    setProviderName(r.provider_name);
    setPolicyNumber(r.policy_number);
    setCoverageType(r.coverage_type);
    setPremiumAmount(String(r.premium_amount));
    setStartDate(r.start_date);
    setExpiryDate(r.expiry_date);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        vehicle_id: Number(vehicleId),
        provider_name: providerName,
        policy_number: policyNumber,
        coverage_type: coverageType,
        premium_amount: Number(premiumAmount),
        start_date: startDate,
        expiry_date: expiryDate,
      };
      if (editing) {
        await apiRequest(`/api/compliance/insurance/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        onToast('success', 'Insurance policy updated.');
      } else {
        await apiRequest('/api/compliance/insurance', { method: 'POST', body: JSON.stringify(payload) });
        onToast('success', 'Insurance policy registered.');
      }
      setFormOpen(false);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save insurance policy.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/compliance/insurance/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'Insurance policy deleted.');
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
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Insurance Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track motor insurance policies, coverage periods, and automated expiry alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add Insurance Policy</span>
        </button>
      </div>

      {expiringCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              <strong className="font-semibold">{expiringCount} insurance record(s)</strong> are expired or expiring within 30 days.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'Expiring Soon' ? '' : 'Expiring Soon')}
            className="font-medium text-amber-900 underline whitespace-nowrap"
          >
            {statusFilter === 'Expiring Soon' ? 'Show All' : 'Filter Expiring Soon'}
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
            placeholder="Search policy number, provider, registration plate, or owner..."
            className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Expiring Soon">Expiring Soon</option>
          <option value="Expired">Expired</option>
        </select>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-5 py-3">Policy Number</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Provider &amp; Coverage</th>
                <th className="px-4 py-3">Premium</th>
                <th className="px-4 py-3">Validity Window</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading insurance records...</td></tr>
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
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">No insurance policies found.</td></tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono font-medium text-blue-700 whitespace-nowrap">{r.policy_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900">{r.registration_number}</div>
                      <div className="text-[11px] text-slate-500">{r.owner_name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{r.provider_name}</div>
                      <div className="text-[11px] text-slate-500">{r.coverage_type}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      ₹{r.premium_amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {r.start_date} → {r.expiry_date}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusTag status={r.status} /></td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setDetailItem(r)} title="View Policy" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => openEdit(r)} title="Edit Policy" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(r)} title="Delete Policy" className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700">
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

      <Modal open={formOpen} title={editing ? `Edit Policy · ${editing.policy_number}` : 'Add Vehicle Insurance'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle</label>
              <select required value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.registration_number} — {v.make_model}</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Insurance Provider</label>
              <input type="text" required value={providerName} onChange={(e) => setProviderName(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Policy Number</label>
              <input type="text" required value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value.toUpperCase())} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Coverage Type</label>
              <select value={coverageType} onChange={(e) => setCoverageType(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Comprehensive">Comprehensive</option>
                <option value="Zero Depreciation">Zero Depreciation</option>
                <option value="Third Party">Third Party</option>
                <option value="Commercial Third Party">Commercial Third Party</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Annual Premium (₹)</label>
              <input type="number" required min={100} value={premiumAmount} onChange={(e) => setPremiumAmount(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">Save Policy</button>
          </div>
        </form>
      </Modal>

      {/* View Policy Modal */}
      <Modal
        open={Boolean(detailItem)}
        title={detailItem ? `Insurance Policy · ${detailItem.policy_number}` : 'Insurance Policy'}
        onClose={() => setDetailItem(null)}
      >
        {detailItem && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div><span className="text-slate-500 block">Vehicle Plate</span><span className="font-mono font-semibold text-slate-900">{detailItem.registration_number}</span></div>
            <div><span className="text-slate-500 block">Vehicle Model</span><span className="text-slate-900">{detailItem.make_model ?? '—'}</span></div>
            <div><span className="text-slate-500 block">Registered Owner</span><span className="font-medium text-slate-900">{detailItem.owner_name ?? '—'}</span></div>
            <div><span className="text-slate-500 block">Status</span><StatusTag status={detailItem.status} /></div>
            <div><span className="text-slate-500 block">Provider</span><span className="font-medium text-slate-900">{detailItem.provider_name}</span></div>
            <div><span className="text-slate-500 block">Coverage Type</span><span className="text-slate-900">{detailItem.coverage_type}</span></div>
            <div><span className="text-slate-500 block">Annual Premium</span><span className="font-mono font-semibold text-slate-900">₹{detailItem.premium_amount.toLocaleString('en-IN')}</span></div>
            <div><span className="text-slate-500 block">Validity Window</span><span className="font-mono text-slate-900">{detailItem.start_date} → {detailItem.expiry_date}</span></div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Insurance Record"
        message={`Delete policy ${deleteTarget?.policy_number} for ${deleteTarget?.registration_number}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
