import React, { useEffect, useState } from 'react';
import { Plus, Search, Printer, Info } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { PaymentRecord, TrafficFine } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

function formatPaymentMethod(method: string): string {
  return method.replace(/\s+Simulation$/i, '');
}

export function PaymentsView({ onToast }: { onToast: (type: 'success' | 'error', text: string) => void }) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [unpaidFines, setUnpaidFines] = useState<TrafficFine[]>([]);
  const [q, setQ] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [fineId, setFineId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI Simulation' | 'Card Simulation' | 'NetBanking Simulation' | 'Cash Counter'>('UPI Simulation');

  const [receiptItem, setReceiptItem] = useState<PaymentRecord | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (methodFilter) params.set('method', methodFilter);

      const [payRes, fineRes] = await Promise.all([
        apiRequest<{ payments: PaymentRecord[] }>(`/api/enforcement/payments?${params.toString()}`),
        apiRequest<{ fines: TrafficFine[] }>('/api/enforcement/fines?status=Unpaid'),
      ]);
      setPayments(payRes.payments);
      setUnpaidFines(fineRes.fines);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load payment records.';
      setError(msg);
      onToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadData, 150);
    return () => clearTimeout(t);
  }, [q, methodFilter]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/enforcement/payments', {
        method: 'POST',
        body: JSON.stringify({
          fine_id: Number(fineId),
          payment_method: paymentMethod,
        }),
      });
      onToast('success', 'Payment recorded and fine marked Paid.');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to record payment.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Payment Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Fine settlement ledger, transaction references, and printable receipts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFineId(unpaidFines[0] ? String(unpaidFines[0].id) : '');
            setCreateOpen(true);
          }}
          disabled={unpaidFines.length === 0}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Record Payment</span>
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
        <Info className="h-4 w-4 text-blue-700 shrink-0" />
        <span>
          Payment Ledger Notice: Fine settlements are logged internally for record-keeping and receipts; no live banking or card gateway charges are processed.
        </span>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search payment ID, transaction ref, fine ID, or vehicle plate..."
            className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Methods</option>
          <option value="UPI Simulation">UPI</option>
          <option value="Card Simulation">Card</option>
          <option value="NetBanking Simulation">NetBanking</option>
          <option value="Cash Counter">Cash Counter</option>
        </select>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-5 py-3">Payment ID</th>
                <th className="px-4 py-3">Fine &amp; Vehicle</th>
                <th className="px-4 py-3">Method &amp; Txn Ref</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Payment Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading payment records...</td></tr>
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
              ) : payments.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">No payment records found.</td></tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono font-medium text-blue-700 whitespace-nowrap">{p.payment_code}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900">{p.fine_code} · {p.registration_number}</div>
                      <div className="text-[11px] text-slate-500">{p.owner_name} — {p.violation_type}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{formatPaymentMethod(p.payment_method)}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.transaction_ref}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      ₹{p.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{p.payment_date}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusTag status={p.payment_status} /></td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setReceiptItem(p)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Receipt</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      <Modal open={createOpen} title="Record Fine Payment" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Unpaid Traffic Fine</label>
            <select required value={fineId} onChange={(e) => setFineId(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Select unpaid fine...</option>
              {unpaidFines.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.fine_code} — {f.registration_number} ({f.violation_type}) · ₹{f.fine_amount}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="UPI Simulation">UPI</option>
              <option value="Card Simulation">Card</option>
              <option value="NetBanking Simulation">NetBanking</option>
              <option value="Cash Counter">Cash Counter</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800">Confirm Payment</button>
          </div>
        </form>
      </Modal>

      {/* Printable Payment Receipt */}
      <Modal open={Boolean(receiptItem)} title="Payment Receipt" onClose={() => setReceiptItem(null)}>
        {receiptItem && (
          <div className="space-y-4 text-xs">
            <div className="border border-slate-300 rounded p-5 space-y-3 bg-white">
              <div className="flex justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">RTO MANAGEMENT · PAYMENT RECEIPT</div>
                </div>
                <span className="font-mono font-bold text-emerald-700">{receiptItem.payment_code}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-slate-500 block">Transaction Ref</span><span className="font-mono font-semibold">{receiptItem.transaction_ref}</span></div>
                <div><span className="text-slate-500 block">Fine Reference</span><span className="font-mono">{receiptItem.fine_code}</span></div>
                <div><span className="text-slate-500 block">Vehicle Number</span><span className="font-mono font-semibold">{receiptItem.registration_number}</span></div>
                <div><span className="text-slate-500 block">Owner</span><span>{receiptItem.owner_name}</span></div>
                <div><span className="text-slate-500 block">Method</span><span>{formatPaymentMethod(receiptItem.payment_method)}</span></div>
                <div><span className="text-slate-500 block">Amount Paid</span><span className="font-mono font-bold">₹{receiptItem.amount.toLocaleString('en-IN')}</span></div>
                <div><span className="text-slate-500 block">Timestamp</span><span className="font-mono">{receiptItem.payment_date}</span></div>
                <div><span className="text-slate-500 block">Status</span><span className="font-semibold">{receiptItem.payment_status}</span></div>
              </div>
            </div>
            <div className="flex justify-end no-print">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
