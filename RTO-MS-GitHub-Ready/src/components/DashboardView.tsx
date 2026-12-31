import { useEffect, useState } from 'react';
import {
  UserPlus,
  Car,
  AlertOctagon,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { ActivityLog, NavSection } from '../types.ts';

interface DashboardStatsResponse {
  kpis: {
    totalApplicants: number;
    totalVehicles: number;
    totalDrivingLicences: number;
    totalLearnerLicences: number;
    pendingApplications: number;
    approvedApplications: number;
    rejectedApplications: number;
    totalTrafficFines: number;
    totalFineAmount: number;
    paidFines: number;
    paidFineAmount: number;
    unpaidFines: number;
    unpaidFineAmount: number;
    expiringInsurance: number;
    expiringPuc: number;
    unreadNotifications: number;
  };
  monthlyOverview: Array<{ month: string; applicants: number; vehicles: number; licences: number }>;
  vehicleFuelBreakdown: Array<{ label: string; value: number }>;
  recentActivities: ActivityLog[];
}

export function DashboardView({
  onNavigate,
  onSyncUnread,
}: {
  onNavigate: (section: NavSection) => void;
  onSyncUnread: (count: number) => void;
}) {
  const [data, setData] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardStatsResponse>('/api/dashboard/stats');
      setData(res);
      onSyncUnread(res.kpis.unreadNotifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 rounded bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-lg border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700 flex items-center justify-between gap-4">
        <span>{error ?? 'Dashboard data unavailable.'}</span>
        <button
          type="button"
          onClick={loadStats}
          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis, monthlyOverview, vehicleFuelBreakdown, recentActivities } = data;
  const maxMonthlyVal = Math.max(
    1,
    ...monthlyOverview.flatMap((m) => [m.applicants, m.vehicles, m.licences])
  );
  const totalFuelVehicles = Math.max(
    1,
    vehicleFuelBreakdown.reduce((acc, item) => acc + item.value, 0)
  );

  return (
    <div className="space-y-6">
      {/* Page Heading & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live database summary across applicants, driving licences, registered vehicles, compliance, and traffic fines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('applicants')}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Register Applicant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('vehicles')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Car className="h-3.5 w-3.5" />
            <span>Register Vehicle</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('fines')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <AlertOctagon className="h-3.5 w-3.5" />
            <span>Issue Fine</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('qr-system')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Verify QR</span>
          </button>
          <button
            type="button"
            onClick={loadStats}
            aria-label="Refresh dashboard"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('applicants')}
          className="text-left rounded-lg border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Total Applicants</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {kpis.totalApplicants}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">Registered citizen profiles</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('vehicles')}
          className="text-left rounded-lg border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Registered Vehicles</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {kpis.totalVehicles}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">Active fleet &amp; private units</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('driving-licence')}
          className="text-left rounded-lg border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Active Driving Licences</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {kpis.totalDrivingLicences}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Plus <span className="font-mono">{kpis.totalLearnerLicences}</span> active learner licences
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fines')}
          className="text-left rounded-lg border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Total Traffic Fines</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {kpis.totalTrafficFines}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            ₹{kpis.totalFineAmount.toLocaleString('en-IN')} assessed
          </div>
        </button>
      </div>

      {/* Application Status, Fine Settlement & Compliance Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-semibold text-slate-700">Licence Applications Status</div>
          <div className="mt-4 grid grid-cols-3 gap-3 divide-x divide-slate-200">
            <div>
              <div className="text-xs text-amber-700 font-medium">Pending</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {kpis.pendingApplications}
              </div>
            </div>
            <div className="pl-3">
              <div className="text-xs text-emerald-700 font-medium">Approved</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {kpis.approvedApplications}
              </div>
            </div>
            <div className="pl-3">
              <div className="text-xs text-red-700 font-medium">Rejected</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {kpis.rejectedApplications}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-semibold text-slate-700">Fine Collection Breakdown</div>
          <div className="mt-4 grid grid-cols-2 gap-4 divide-x divide-slate-200">
            <div>
              <div className="text-xs text-emerald-700 font-medium">Paid Fines ({kpis.paidFines})</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                ₹{kpis.paidFineAmount.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="pl-4">
              <div className="text-xs text-red-700 font-medium">Unpaid Fines ({kpis.unpaidFines})</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                ₹{kpis.unpaidFineAmount.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-semibold text-slate-700">Compliance Expiry Alerts</div>
          <div className="mt-4 grid grid-cols-2 gap-4 divide-x divide-slate-200">
            <button
              type="button"
              onClick={() => onNavigate('insurance')}
              className="text-left hover:opacity-80"
            >
              <div className="text-xs text-amber-700 font-medium">Insurance Expiring</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-red-700">
                {kpis.expiringInsurance}
              </div>
              <div className="text-[11px] text-slate-500">Expired or &le;30 days</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('puc')}
              className="text-left pl-4 hover:opacity-80"
            >
              <div className="text-xs text-amber-700 font-medium">PUC Expiring / Fail</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-red-700">
                {kpis.expiringPuc}
              </div>
              <div className="text-[11px] text-slate-500">Requires emission test</div>
            </button>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly Registration Overview</h2>
              <p className="text-xs text-slate-500">6-month database activity across applicants, vehicles, and licences</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-700 inline-block" />
                Applicants
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600 inline-block" />
                Vehicles
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500 inline-block" />
                Licences
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[340px]">
              <div className="h-56 flex items-end justify-between gap-3 pt-4 border-b border-slate-200 pb-2">
                {monthlyOverview.map((m) => (
                  <div key={m.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1.5 h-44">
                      <div
                        title={`Applicants: ${m.applicants}`}
                        style={{ height: `${Math.max(4, (m.applicants / maxMonthlyVal) * 100)}%` }}
                        className="w-3.5 sm:w-4 rounded-t bg-blue-700 transition-all"
                      />
                      <div
                        title={`Vehicles: ${m.vehicles}`}
                        style={{ height: `${Math.max(4, (m.vehicles / maxMonthlyVal) * 100)}%` }}
                        className="w-3.5 sm:w-4 rounded-t bg-emerald-600 transition-all"
                      />
                      <div
                        title={`Licences: ${m.licences}`}
                        style={{ height: `${Math.max(4, (m.licences / maxMonthlyVal) * 100)}%` }}
                        className="w-3.5 sm:w-4 rounded-t bg-amber-500 transition-all"
                      />
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">{m.month}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-6 text-center text-[11px] font-mono tabular-nums text-slate-600">
                {monthlyOverview.map((m) => (
                  <div key={m.month}>
                    {m.applicants}/{m.vehicles}/{m.licences}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Registered Fleet by Fuel Type</h2>
          <p className="text-xs text-slate-500 mb-5">Distribution across active vehicle records</p>

          <div className="space-y-4">
            {vehicleFuelBreakdown.length === 0 ? (
              <div className="text-xs text-slate-500">No vehicle records available.</div>
            ) : (
              vehicleFuelBreakdown.map((item) => {
                const pct = Math.round((item.value / totalFuelVehicles) * 100);
                return (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">{item.label}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {item.value} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded bg-blue-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Activities Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Administrative Activities</h2>
            <p className="text-xs text-slate-500">Audit trail recorded directly from database transactions</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-6 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-6 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentActivities.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-6 text-center text-slate-500">
                    No activity logs recorded yet.
                  </td>
                </tr>
              ) : (
                recentActivities.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="px-6 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {log.created_at}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{log.admin_username}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{log.module}</td>
                    <td className="px-4 py-3 text-slate-900 whitespace-nowrap">{log.action}</td>
                    <td className="px-4 py-3 font-mono text-blue-700 whitespace-nowrap">{log.entity_ref ?? '—'}</td>
                    <td className="px-6 py-3 text-slate-600">{log.details ?? '—'}</td>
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
