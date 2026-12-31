import { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FileDown, Printer, Search } from 'lucide-react';
import { apiRequest } from '../api/client.ts';

type ReportKey =
  | 'applicants'
  | 'learner_licences'
  | 'driving_licences'
  | 'vehicles'
  | 'insurance'
  | 'puc'
  | 'fines'
  | 'payments';

const REPORT_OPTIONS: Array<{ key: ReportKey; label: string }> = [
  { key: 'applicants', label: 'Applicants' },
  { key: 'learner_licences', label: 'Learner Licences' },
  { key: 'driving_licences', label: 'Driving Licences' },
  { key: 'vehicles', label: 'Registered Vehicles' },
  { key: 'insurance', label: 'Insurance Policies' },
  { key: 'puc', label: 'PUC Certificates' },
  { key: 'fines', label: 'Traffic Fines' },
  { key: 'payments', label: 'Payments' },
];

const STATUS_OPTIONS_BY_REPORT: Record<ReportKey, string[]> = {
  applicants: ['Male', 'Female', 'Other'],
  learner_licences: ['Pending', 'Scheduled', 'Approved', 'Rejected'],
  driving_licences: ['Pending', 'Scheduled', 'Approved', 'Renewed', 'Rejected'],
  vehicles: ['Active', 'Suspended', 'Transferred', 'Scrapped'],
  insurance: ['Active', 'Expiring Soon', 'Expired'],
  puc: ['Valid', 'Expiring Soon', 'Expired', 'Failed'],
  fines: ['Unpaid', 'Paid', 'Waived'],
  payments: ['Completed', 'Pending', 'Failed', 'Refunded'],
};

export function ReportsView({ onToast }: { onToast: (type: 'success' | 'error', text: string) => void }) {
  const [reportType, setReportType] = useState<ReportKey>('vehicles');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (statusFilter) params.set('status', statusFilter);
      if (q.trim()) params.set('q', q.trim());

      const res = await apiRequest<{ title: string; rows: Array<Record<string, unknown>> }>(
        `/api/reports/${reportType}?${params.toString()}`
      );
      setTitle(res.title);
      setRows(res.rows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load report.';
      setError(msg);
      onToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadReport, 150);
    return () => clearTimeout(t);
  }, [reportType, fromDate, toDate, statusFilter, q]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const statusChoices = STATUS_OPTIONS_BY_REPORT[reportType] ?? [];

  const formatCell = (col: string, val: unknown): string => {
    if (val === null || val === undefined) return '—';
    if (col === 'payment_method' && typeof val === 'string') {
      return val.replace(/\s+Simulation$/i, '');
    }
    return String(val);
  };

  const handleExportPdf = () => {
    if (rows.length === 0) {
      onToast('error', 'No rows available to export.');
      return;
    }
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`RTO Management System — ${title}`, 14, 16);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(
      `Generated on ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
      14,
      22
    );

    const headers = columns.map((c) => c.replace(/_/g, ' ').toUpperCase());
    const body = rows.map((r) => columns.map((c) => formatCell(c, r[c])));

    autoTable(doc, {
      head: [headers],
      body,
      startY: 28,
      margin: { bottom: 16 },
      pageBreak: 'auto',
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [11, 25, 44] },
      didDrawPage: (data) => {
        const pageHeight = doc.internal.pageSize.getHeight();
        const pageWidth = doc.internal.pageSize.getWidth();
        doc.setFontSize(8);
        doc.setTextColor(120);
        doc.text(
          'RTO Management System',
          14,
          pageHeight - 8
        );
        doc.text(
          `Page ${data.pageNumber} of ${doc.getNumberOfPages()}`,
          pageWidth - 14,
          pageHeight - 8,
          { align: 'right' }
        );
      },
    });

    doc.save(`RTO_Management_${reportType}_${new Date().toISOString().slice(0, 10)}.pdf`);
    onToast('success', 'PDF report exported.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Reports &amp; Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">
            Filter operational datasets by date range and status, and export formatted PDF or print reports.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <FileDown className="h-4 w-4" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-1 rounded-md bg-slate-200/70 p-1 w-fit no-print">
        {REPORT_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => {
              setReportType(opt.key);
              setStatusFilter('');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              reportType === opt.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 no-print">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter report records..."
            className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label={reportType === 'applicants' ? 'Filter by gender' : 'Filter by status'}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">{reportType === 'applicants' ? 'All Genders' : 'All Statuses'}</option>
          {statusChoices.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
        <div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Report Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title || 'Report Preview'}</h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">{rows.length} matching database record(s)</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                {columns.map((col) => (
                  <th key={col} className="px-4 py-3 whitespace-nowrap capitalize">
                    {col.replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="px-5 py-8 text-center text-slate-500">
                    Generating report...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="px-5 py-8 text-center">
                    <div className="text-red-700 font-medium mb-2">{error}</div>
                    <button
                      type="button"
                      onClick={loadReport}
                      className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="px-5 py-8 text-center text-slate-500">
                    No records match the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80">
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatCell(col, row[col])}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
