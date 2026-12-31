import React, { useEffect, useState } from 'react';
import { Plus, Search, Printer, Wallet, Ban, Trash2, Pencil } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { TrafficFine, Vehicle } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

export function FinesView({ onToast }: { onToast: (type: 'success' | 'error', text: string) => void }) {
  const [fines, setFines] = useState<TrafficFine[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [vehicleId, setVehicleId] = useState('');
  const [violationType, setViolationType] = useState('Over Speeding');
  const [violationDescription, setViolationDescription] = useState('');
  const [location, setLocation] = useState('');
  const [fineAmount, setFineAmount] = useState('1000');

  const [editTarget, setEditTarget] = useState<TrafficFine | null>(null);
  const [editViolationType, setEditViolationType] = useState('Over Speeding');
  const [editViolationDescription, setEditViolationDescription] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editFineAmount, setEditFineAmount] = useState('1000');
  const [editDueDate, setEditDueDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [payTarget, setPayTarget] = useState<TrafficFine | null>(null);
  const [payMethod, setPayMethod] = useState<'UPI Simulation' | 'Card Simulation' | 'NetBanking Simulation' | 'Cash Counter'>('UPI Simulation');

  const [receiptItem, setReceiptItem] = useState<TrafficFine | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TrafficFine | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);

      const [fRes, vRes] = await Promise.all([
        apiRequest<{ fines: TrafficFine[] }>(`/api/enforcement/fines?${params.toString()}`),
        apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles'),
      ]);
      setFines(fRes.fines);
      setVehicles(vRes.vehicles);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load traffic fines.';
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

  const openEdit = (f: TrafficFine) => {
    setEditTarget(f);
    setEditViolationType(f.violation_type);
    setEditViolationDescription(f.violation_description);
    setEditLocation(f.location);
    setEditFineAmount(String(f.fine_amount));
    setEditDueDate(f.due_date);
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/api/enforcement/fines/${editTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          violation_type: editViolationType,
          violation_description: editViolationDescription,
          location: editLocation,
          fine_amount: Number(editFineAmount),
          due_date: editDueDate,
        }),
      });
      onToast('success', `Fine ${editTarget.fine_code} updated.`);
      setEditTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update fine.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/enforcement/fines', {
        method: 'POST',
        body: JSON.stringify({
          vehicle_id: Number(vehicleId),
          violation_type: violationType,
          violation_description: violationDescription,
          location,
          fine_amount: Number(fineAmount),
        }),
      });
      onToast('success', 'Traffic violation fine generated.');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to issue fine.');
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await apiRequest('/api/enforcement/payments', {
        method: 'POST',
        body: JSON.stringify({
          fine_id: payTarget.id,
          payment_method: payMethod,
        }),
      });
      onToast('success', `Payment recorded for ${payTarget.fine_code}.`);
      setPayTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Payment recording failed.');
    }
  };

  const handleWaive = async (fine: TrafficFine) => {
    try {
      await apiRequest(`/api/enforcement/fines/${fine.id}/waive`, { method: 'PATCH' });
      onToast('success', `Fine ${fine.fine_code} marked as waived.`);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to waive fine.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/enforcement/fines/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', `Fine ${deleteTarget.fine_code} deleted.`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to delete fine.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Traffic Fine Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Generate traffic violation challans, track paid and unpaid records, print fine receipts, and record settlements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setVehicleId(vehicles[0] ? String(vehicles[0].id) : '');
            setViolationDescription('');
            setLocation('');
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Generate Traffic Fine</span>
        </button>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search fine ID, violation type, vehicle plate, or owner..."
            className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Payment Statuses</option>
          <option value="Unpaid">Unpaid</option>
          <option value="Paid">Paid</option>
          <option value="Waived">Waived</option>
        </select>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-5 py-3">Fine ID</th>
                <th className="px-4 py-3">Vehicle &amp; Owner</th>
                <th className="px-4 py-3">Violation &amp; Location</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Issue / Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading traffic fines...</td></tr>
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
              ) : fines.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">No traffic fine records found.</td></tr>
              ) : (
                fines.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono font-medium text-blue-700 whitespace-nowrap">{f.fine_code}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900">{f.registration_number}</div>
                      <div className="text-[11px] text-slate-500">{f.owner_name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{f.violation_type}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                        {f.location} — {f.violation_description}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      ₹{f.fine_amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      <div>{f.issue_date}</div>
                      <div className="text-[11px] text-slate-400">Due {f.due_date}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusTag status={f.payment_status} /></td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {f.payment_status === 'Unpaid' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(f)}
                              title="Edit Fine"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPayTarget(f)}
                              title="Record Payment"
                              className="rounded p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                            >
                              <Wallet className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleWaive(f)}
                              title="Waive Fine"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-700"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptItem(f)}
                          title="Print Fine Receipt"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                        {f.payment_status !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(f)}
                            title="Delete Fine"
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Fine Modal */}
      <Modal open={createOpen} title="Generate Traffic Violation Fine" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle</label>
            <select required value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Select vehicle...</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.registration_number} — {v.make_model} ({v.owner_name})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Violation Type</label>
              <select value={violationType} onChange={(e) => setViolationType(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Over Speeding">Over Speeding</option>
                <option value="Signal Jumping">Signal Jumping</option>
                <option value="No Helmet">No Helmet</option>
                <option value="No Seatbelt">No Seatbelt</option>
                <option value="Expired PUC">Expired PUC</option>
                <option value="No Valid Insurance">No Valid Insurance</option>
                <option value="Wrong Side Parking">Wrong Side Parking</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fine Amount (₹)</label>
              <input type="number" required min={100} value={fineAmount} onChange={(e) => setFineAmount(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
            <input type="text" required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. MG Road Junction" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Violation Description</label>
            <textarea required rows={2} value={violationDescription} onChange={(e) => setViolationDescription(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">Issue Challan</button>
          </div>
        </form>
      </Modal>

      {/* Edit Fine Modal */}
      <Modal
        open={Boolean(editTarget)}
        title={`Edit Traffic Fine · ${editTarget?.fine_code ?? ''}`}
        onClose={() => setEditTarget(null)}
      >
        <form onSubmit={handleEditSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Violation Type</label>
              <select value={editViolationType} onChange={(e) => setEditViolationType(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Over Speeding">Over Speeding</option>
                <option value="Signal Jumping">Signal Jumping</option>
                <option value="No Helmet">No Helmet</option>
                <option value="No Seatbelt">No Seatbelt</option>
                <option value="Expired PUC">Expired PUC</option>
                <option value="No Valid Insurance">No Valid Insurance</option>
                <option value="Wrong Side Parking">Wrong Side Parking</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fine Amount (₹)</label>
              <input type="number" required min={100} value={editFineAmount} onChange={(e) => setEditFineAmount(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
              <input type="text" required value={editLocation} onChange={(e) => setEditLocation(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input type="date" required value={editDueDate} onChange={(e) => setEditDueDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Violation Description</label>
            <textarea required rows={2} value={editViolationDescription} onChange={(e) => setEditViolationDescription(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" disabled={savingEdit} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60">
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        title={`Record Fine Payment · ${payTarget?.fine_code ?? ''}`}
        subtitle="Log challan settlement and generate a payment reference."
        onClose={() => setPayTarget(null)}
      >
        {payTarget && (
          <form onSubmit={handlePay} className="space-y-4">
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              <div><span className="text-slate-500">Vehicle:</span> <span className="font-mono font-semibold">{payTarget.registration_number}</span></div>
              <div><span className="text-slate-500">Violation:</span> {payTarget.violation_type}</div>
              <div><span className="text-slate-500">Payable Amount:</span> <span className="font-mono font-bold text-slate-900">₹{payTarget.fine_amount.toLocaleString('en-IN')}</span></div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="UPI Simulation">UPI</option>
                <option value="Card Simulation">Card</option>
                <option value="NetBanking Simulation">NetBanking</option>
                <option value="Cash Counter">Cash Counter</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
              <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">Record Payment</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Fine Receipt */}
      <Modal open={Boolean(receiptItem)} title="Traffic Violation Notice" onClose={() => setReceiptItem(null)}>
        {receiptItem && (
          <div className="space-y-4 text-xs">
            <div className="border border-slate-300 rounded p-5 space-y-3 bg-white">
              <div className="flex justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">RTO MANAGEMENT · TRAFFIC VIOLATION CHALLAN</div>
                </div>
                <span className="font-mono font-bold text-blue-700">{receiptItem.fine_code}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-slate-500 block">Vehicle Plate</span><span className="font-mono font-semibold">{receiptItem.registration_number}</span></div>
                <div><span className="text-slate-500 block">Registered Owner</span><span className="font-medium">{receiptItem.owner_name}</span></div>
                <div><span className="text-slate-500 block">Violation</span><span>{receiptItem.violation_type}</span></div>
                <div><span className="text-slate-500 block">Fine Amount</span><span className="font-mono font-bold">₹{receiptItem.fine_amount.toLocaleString('en-IN')}</span></div>
                <div className="col-span-2"><span className="text-slate-500 block">Location &amp; Notes</span><span>{receiptItem.location} — {receiptItem.violation_description}</span></div>
                <div><span className="text-slate-500 block">Issue Date</span><span className="font-mono">{receiptItem.issue_date}</span></div>
                <div><span className="text-slate-500 block">Status</span><span className="font-semibold">{receiptItem.payment_status}</span></div>
              </div>
            </div>
            <div className="flex justify-end no-print">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
                <Printer className="h-3.5 w-3.5" />
                <span>Print Notice</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Traffic Fine"
        message={`Delete traffic violation ${deleteTarget?.fine_code}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
