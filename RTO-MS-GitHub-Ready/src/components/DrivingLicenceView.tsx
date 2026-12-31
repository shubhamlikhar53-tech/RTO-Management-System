import React, { useEffect, useState } from 'react';
import { Plus, Search, Calendar, CheckCircle, XCircle, RotateCw, Printer, Eye } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { DrivingLicence, LearnerLicence, LicenceExamination } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

interface DrivingLicenceViewProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function DrivingLicenceView({ onToast }: DrivingLicenceViewProps) {
  const [tab, setTab] = useState<'licences' | 'exams'>('licences');
  const [licences, setLicences] = useState<DrivingLicence[]>([]);
  const [approvedLearners, setApprovedLearners] = useState<LearnerLicence[]>([]);
  const [exams, setExams] = useState<LicenceExamination[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New permanent DL modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedLL, setSelectedLL] = useState('');
  const [vehicleClass, setVehicleClass] = useState('LMV');
  const [remarks, setRemarks] = useState('');

  // Schedule driving exam modal
  const [examTarget, setExamTarget] = useState<DrivingLicence | null>(null);
  const [examDate, setExamDate] = useState('');
  const [examSlot, setExamSlot] = useState('11:00 AM');
  const [testCenter, setTestCenter] = useState('Main Driving Track');
  const [examinerName, setExaminerName] = useState('Inspector K. Murthy');

  // Record result modal
  const [resultTarget, setResultTarget] = useState<LicenceExamination | null>(null);
  const [examScore, setExamScore] = useState('88');
  const [examResult, setExamResult] = useState<'Passed' | 'Failed' | 'Absent'>('Passed');
  const [examNotes, setExamNotes] = useState('');

  // Printable Driving Licence Card & History Detail Modal
  const [cardItem, setCardItem] = useState<DrivingLicence | null>(null);
  const [detailItem, setDetailItem] = useState<DrivingLicence | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);

      const [dlRes, llRes, exRes] = await Promise.all([
        apiRequest<{ drivingLicences: DrivingLicence[] }>(`/api/licences/driving?${params.toString()}`),
        apiRequest<{ learnerLicences: LearnerLicence[] }>('/api/licences/learner?status=Approved'),
        apiRequest<{ examinations: LicenceExamination[] }>('/api/licences/exams?type=Permanent'),
      ]);

      setLicences(dlRes.drivingLicences);
      setApprovedLearners(llRes.learnerLicences);
      setExams(exRes.examinations);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load driving licences.';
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/licences/driving', {
        method: 'POST',
        body: JSON.stringify({
          learner_licence_id: Number(selectedLL),
          vehicle_class: vehicleClass,
          remarks,
        }),
      });
      onToast('success', 'Permanent driving licence application submitted.');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create application.');
    }
  };

  const handleDecision = async (item: DrivingLicence, decision: 'Approved' | 'Rejected') => {
    try {
      await apiRequest(`/api/licences/driving/${item.id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      onToast('success', `Driving licence application ${decision.toLowerCase()}.`);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Decision failed.');
    }
  };

  const handleRenew = async (item: DrivingLicence) => {
    try {
      await apiRequest(`/api/licences/driving/${item.id}/renew`, { method: 'POST' });
      onToast('success', `Driving licence ${item.licence_number} renewed for 5 years.`);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Renewal failed.');
    }
  };

  const handleScheduleExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTarget) return;
    try {
      await apiRequest('/api/licences/exams', {
        method: 'POST',
        body: JSON.stringify({
          licence_type: 'Permanent',
          target_id: examTarget.id,
          scheduled_date: examDate,
          scheduled_slot: examSlot,
          test_center: testCenter,
          examiner_name: examinerName,
        }),
      });
      onToast('success', 'Practical driving test scheduled.');
      setExamTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to schedule exam.');
    }
  };

  const handleSaveExamResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resultTarget) return;
    try {
      await apiRequest(`/api/licences/exams/${resultTarget.id}/result`, {
        method: 'PATCH',
        body: JSON.stringify({
          score: examResult === 'Absent' ? null : Number(examScore),
          result: examResult,
          notes: examNotes,
        }),
      });
      onToast('success', 'Driving test result saved.');
      setResultTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to record result.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Permanent Driving Licence</h1>
          <p className="mt-1 text-sm text-slate-600">
            Process permanent licence applications from approved learner licences, driving exams, renewals, and licence card prints.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (approvedLearners[0]) {
              setSelectedLL(String(approvedLearners[0].id));
              setVehicleClass(approvedLearners[0].vehicle_class);
            } else {
              setSelectedLL('');
              setVehicleClass('LMV');
            }
            setRemarks('');
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>New Permanent Application</span>
        </button>
      </div>

      <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1 w-fit">
        <button
          type="button"
          onClick={() => setTab('licences')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
            tab === 'licences' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Licence Records ({licences.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('exams')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
            tab === 'exams' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Driving Examinations ({exams.length})
        </button>
      </div>

      {tab === 'licences' ? (
        <>
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by licence number, application no, or applicant..."
                className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Approved">Approved</option>
              <option value="Renewed">Renewed</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <tr>
                    <th className="px-5 py-3">Application / DL No</th>
                    <th className="px-4 py-3">Holder &amp; Learner Ref</th>
                    <th className="px-4 py-3">Class</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Validity &amp; Renewals</th>
                    <th className="px-5 py-3 text-right">Workflow Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Loading licences...</td></tr>
                  ) : error ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center">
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
                  ) : licences.length === 0 ? (
                    <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">No driving licence records found.</td></tr>
                  ) : (
                    licences.map((dl) => (
                      <tr key={dl.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="font-mono font-medium text-blue-700">{dl.licence_number ?? dl.application_no}</div>
                          {dl.licence_number && <div className="font-mono text-[11px] text-slate-500">{dl.application_no}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{dl.full_name}</div>
                          <div className="font-mono text-[11px] text-slate-500">LL Ref: {dl.learner_number}</div>
                        </td>
                        <td className="px-4 py-3 font-mono font-medium text-slate-800 whitespace-nowrap">{dl.vehicle_class}</td>
                        <td className="px-4 py-3 whitespace-nowrap"><StatusTag status={dl.status} /></td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {dl.validity_date ? `${dl.validity_date} (Renewals: ${dl.renewal_count})` : `Applied ${dl.applied_date}`}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailItem(dl)}
                              title="View History & Details"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {!dl.licence_number && dl.status !== 'Rejected' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExamTarget(dl);
                                    setExamDate(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
                                  }}
                                  title="Schedule Driving Test"
                                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                                >
                                  <Calendar className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDecision(dl, 'Approved')}
                                  title="Approve & Issue Licence"
                                  className="rounded p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                                >
                                  <CheckCircle className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDecision(dl, 'Rejected')}
                                  title="Reject Application"
                                  className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                >
                                  <XCircle className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            {dl.licence_number && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRenew(dl)}
                                  title="Renew Licence (+5 Years)"
                                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                                >
                                  <RotateCw className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCardItem(dl)}
                                  title="Print Licence Card"
                                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                >
                                  <Printer className="h-4 w-4" />
                                </button>
                              </>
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
        </>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <tr>
                  <th className="px-5 py-3">Exam Code</th>
                  <th className="px-4 py-3">DL Application</th>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Schedule &amp; Track</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading driving exams...</td></tr>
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
                ) : exams.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">No driving examinations scheduled.</td></tr>
                ) : exams.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono font-medium text-blue-700">{ex.exam_code}</td>
                    <td className="px-4 py-3 font-mono text-slate-700">{ex.dl_app_no}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{ex.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <div className="font-mono">{ex.scheduled_date} · {ex.scheduled_slot}</div>
                      <div className="text-[11px] text-slate-500">{ex.test_center} ({ex.examiner_name})</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{ex.score !== null ? `${ex.score}/100` : '—'}</td>
                    <td className="px-4 py-3"><StatusTag status={ex.result} /></td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setResultTarget(ex);
                          setExamScore(ex.score !== null ? String(ex.score) : '88');
                          setExamResult(ex.result === 'Failed' ? 'Failed' : 'Passed');
                          setExamNotes(ex.notes ?? '');
                        }}
                        className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Record Result
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Permanent Application Modal */}
      <Modal open={createOpen} title="Apply for Permanent Driving Licence" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Approved Learner Licence Reference</label>
            <select
              required
              value={selectedLL}
              onChange={(e) => {
                setSelectedLL(e.target.value);
                const found = approvedLearners.find((l) => String(l.id) === e.target.value);
                if (found) setVehicleClass(found.vehicle_class);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select approved learner licence...</option>
              {approvedLearners.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.learner_number} — {l.full_name} ({l.vehicle_class})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Class</label>
            <input
              type="text"
              required
              value={vehicleClass}
              onChange={(e) => setVehicleClass(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
              Submit Application
            </button>
          </div>
        </form>
      </Modal>

      {/* Schedule Driving Exam Modal */}
      <Modal open={Boolean(examTarget)} title={`Schedule Driving Test · ${examTarget?.application_no ?? ''}`} onClose={() => setExamTarget(null)}>
        <form onSubmit={handleScheduleExam} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input type="date" required value={examDate} onChange={(e) => setExamDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Slot</label>
              <input type="text" required value={examSlot} onChange={(e) => setExamSlot(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Driving Track / Center</label>
            <input type="text" required value={testCenter} onChange={(e) => setTestCenter(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Examiner</label>
            <input type="text" required value={examinerName} onChange={(e) => setExaminerName(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExamTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">Schedule</button>
          </div>
        </form>
      </Modal>

      {/* Record Exam Result Modal */}
      <Modal open={Boolean(resultTarget)} title={`Record Driving Test Result · ${resultTarget?.exam_code ?? ''}`} onClose={() => setResultTarget(null)}>
        <form onSubmit={handleSaveExamResult} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Result</label>
              <select value={examResult} onChange={(e) => setExamResult(e.target.value as 'Passed' | 'Failed' | 'Absent')} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Passed">Passed</option>
                <option value="Failed">Failed</option>
                <option value="Absent">Absent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Score (0-100)</label>
              <input type="number" min={0} max={100} disabled={examResult === 'Absent'} value={examScore} onChange={(e) => setExamScore(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input type="text" value={examNotes} onChange={(e) => setExamNotes(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResultTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">Save</button>
          </div>
        </form>
      </Modal>

      {/* Printable Driving Licence Card */}
      <Modal
        open={Boolean(cardItem)}
        title="Driving Licence Card"
        onClose={() => setCardItem(null)}
      >
        {cardItem && (
          <div className="space-y-4">
            <div className="rounded-lg border-2 border-slate-800 bg-slate-50 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-300 pb-2.5">
                <div>
                  <div className="text-xs font-bold tracking-wide text-[#0B192C]">RTO MANAGEMENT · DRIVING LICENCE</div>
                </div>
                <span className="font-mono text-xs font-semibold text-blue-800">{cardItem.vehicle_class}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-500 block">Licence Number</span>
                  <span className="font-mono text-base font-bold text-slate-900">{cardItem.licence_number}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Holder Name</span>
                  <span className="font-semibold text-slate-900">{cardItem.full_name}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Date of Birth</span>
                  <span className="font-mono text-slate-900">{cardItem.dob}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Issue Date</span>
                  <span className="font-mono text-slate-900">{cardItem.issue_date}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Valid Until</span>
                  <span className="font-mono font-semibold text-slate-900">{cardItem.validity_date}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-500 block">Address</span>
                  <span className="text-slate-700">{cardItem.address}</span>
                </div>
              </div>
            </div>
            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Licence Card</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
      {/* Driving Licence Detail & History Modal */}
      <Modal
        open={Boolean(detailItem)}
        title={detailItem ? `Driving Licence Details · ${detailItem.licence_number ?? detailItem.application_no}` : 'Driving Licence Details'}
        maxWidthClass="max-w-2xl"
        onClose={() => setDetailItem(null)}
      >
        {detailItem && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-slate-200 pb-4">
              <div><span className="text-slate-500 block">Applicant</span><span className="font-semibold text-slate-900">{detailItem.full_name} ({detailItem.applicant_code})</span></div>
              <div><span className="text-slate-500 block">Application No</span><span className="font-mono">{detailItem.application_no}</span></div>
              <div><span className="text-slate-500 block">DL Number</span><span className="font-mono font-semibold text-blue-700">{detailItem.licence_number ?? 'Not Issued'}</span></div>
              <div><span className="text-slate-500 block">Learner Ref</span><span className="font-mono">{detailItem.learner_number ?? '—'}</span></div>
              <div><span className="text-slate-500 block">Vehicle Class</span><span className="font-mono font-medium">{detailItem.vehicle_class}</span></div>
              <div><span className="text-slate-500 block">Status</span><StatusTag status={detailItem.status} /></div>
              <div><span className="text-slate-500 block">Applied Date</span><span className="font-mono">{detailItem.applied_date}</span></div>
              <div><span className="text-slate-500 block">Issue Date</span><span className="font-mono">{detailItem.issue_date ?? '—'}</span></div>
              <div><span className="text-slate-500 block">Validity Date</span><span className="font-mono">{detailItem.validity_date ?? '—'}</span></div>
              <div><span className="text-slate-500 block">Renewal Count</span><span className="font-mono font-semibold">{detailItem.renewal_count}</span></div>
              <div><span className="text-slate-500 block">Last Renewed</span><span className="font-mono">{detailItem.last_renewed_date ?? 'Never'}</span></div>
              <div><span className="text-slate-500 block">Remarks</span><span className="text-slate-700">{detailItem.remarks || '—'}</span></div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">
                Linked Driving Examinations ({exams.filter((e) => e.driving_licence_id === detailItem.id).length})
              </h4>
              {exams.filter((e) => e.driving_licence_id === detailItem.id).length === 0 ? (
                <div className="text-slate-500">No practical driving tests scheduled for this record yet.</div>
              ) : (
                <div className="space-y-2">
                  {exams
                    .filter((e) => e.driving_licence_id === detailItem.id)
                    .map((e) => (
                      <div key={e.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2">
                        <div>
                          <div className="font-mono font-medium text-slate-900">{e.exam_code} · {e.scheduled_date} ({e.scheduled_slot})</div>
                          <div className="text-[11px] text-slate-500">{e.test_center} · {e.examiner_name}{e.notes ? ` — ${e.notes}` : ''}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-700">{e.score !== null ? `${e.score}/100` : '—'}</span>
                          <StatusTag status={e.result} />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
