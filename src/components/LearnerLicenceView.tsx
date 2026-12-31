import React, { useEffect, useState } from 'react';
import { Plus, Search, CheckSquare, Calendar, Printer, CheckCircle, XCircle } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { Applicant, LearnerLicence, LicenceExamination } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

interface LearnerLicenceViewProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function LearnerLicenceView({ onToast }: LearnerLicenceViewProps) {
  const [tab, setTab] = useState<'applications' | 'exams'>('applications');
  const [items, setItems] = useState<LearnerLicence[]>([]);
  const [exams, setExams] = useState<LicenceExamination[]>([]);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create application modal
  const [createOpen, setCreateOpen] = useState(false);
  const [applicantId, setApplicantId] = useState('');
  const [vehicleClass, setVehicleClass] = useState('LMV');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [docId, setDocId] = useState(true);
  const [docAddr, setDocAddr] = useState(true);
  const [docAge, setDocAge] = useState(true);
  const [docMed, setDocMed] = useState(false);
  const [remarks, setRemarks] = useState('');

  // Verify checklist modal
  const [verifyItem, setVerifyItem] = useState<LearnerLicence | null>(null);
  const [vId, setVId] = useState(false);
  const [vAddr, setVAddr] = useState(false);
  const [vAge, setVAge] = useState(false);
  const [vMed, setVMed] = useState(false);
  const [vStatus, setVStatus] = useState<'Pending' | 'Verified' | 'Discrepancy'>('Verified');
  const [vRemarks, setVRemarks] = useState('');

  // Schedule exam modal
  const [examTarget, setExamTarget] = useState<LearnerLicence | null>(null);
  const [examDate, setExamDate] = useState('');
  const [examSlot, setExamSlot] = useState('10:00 AM');
  const [testCenter, setTestCenter] = useState('Central Zone Track A');
  const [examinerName, setExaminerName] = useState('Inspector R. Hegde');

  // Record exam result modal
  const [resultTarget, setResultTarget] = useState<LicenceExamination | null>(null);
  const [examScore, setExamScore] = useState('85');
  const [examResult, setExamResult] = useState<'Passed' | 'Failed' | 'Absent'>('Passed');
  const [examNotes, setExamNotes] = useState('');

  // Receipt modal
  const [receiptItem, setReceiptItem] = useState<LearnerLicence | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);

      const [llRes, exRes, appRes] = await Promise.all([
        apiRequest<{ learnerLicences: LearnerLicence[] }>(`/api/licences/learner?${params.toString()}`),
        apiRequest<{ examinations: LicenceExamination[] }>('/api/licences/exams?type=Learner'),
        apiRequest<{ applicants: Applicant[] }>('/api/applicants'),
      ]);
      setItems(llRes.learnerLicences);
      setExams(exRes.examinations);
      setApplicants(appRes.applicants);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load learner licence data.';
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
      await apiRequest('/api/licences/learner', {
        method: 'POST',
        body: JSON.stringify({
          applicant_id: Number(applicantId),
          vehicle_class: vehicleClass,
          blood_group: bloodGroup,
          doc_id_proof: docId,
          doc_address_proof: docAddr,
          doc_age_proof: docAge,
          doc_medical_cert: docMed,
          remarks,
        }),
      });
      onToast('success', 'Learner licence application created.');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to submit application.');
    }
  };

  const openVerify = (item: LearnerLicence) => {
    setVerifyItem(item);
    setVId(Boolean(item.doc_id_proof));
    setVAddr(Boolean(item.doc_address_proof));
    setVAge(Boolean(item.doc_age_proof));
    setVMed(Boolean(item.doc_medical_cert));
    setVStatus(item.verification_status);
    setVRemarks(item.remarks ?? '');
  };

  const handleVerifySave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyItem) return;
    try {
      await apiRequest(`/api/licences/learner/${verifyItem.id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          doc_id_proof: vId,
          doc_address_proof: vAddr,
          doc_age_proof: vAge,
          doc_medical_cert: vMed,
          verification_status: vStatus,
          remarks: vRemarks,
        }),
      });
      onToast('success', 'Document checklist updated.');
      setVerifyItem(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update checklist.');
    }
  };

  const handleDecision = async (item: LearnerLicence, decision: 'Approved' | 'Rejected') => {
    try {
      await apiRequest(`/api/licences/learner/${item.id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      onToast('success', `Application ${item.application_no} ${decision.toLowerCase()}.`);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleScheduleExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTarget) return;
    try {
      await apiRequest('/api/licences/exams', {
        method: 'POST',
        body: JSON.stringify({
          licence_type: 'Learner',
          target_id: examTarget.id,
          scheduled_date: examDate,
          scheduled_slot: examSlot,
          test_center: testCenter,
          examiner_name: examinerName,
        }),
      });
      onToast('success', 'Learner examination scheduled.');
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
      onToast('success', 'Examination result recorded.');
      setResultTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save result.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Learner Licence Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage learner applications, document checklists, theory examinations, and licence approvals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setApplicantId(applicants[0] ? String(applicants[0].id) : '');
            setVehicleClass('LMV');
            setBloodGroup('O+');
            setDocId(true);
            setDocAddr(true);
            setDocAge(true);
            setDocMed(false);
            setRemarks('');
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>New Learner Application</span>
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1 w-fit">
        <button
          type="button"
          onClick={() => setTab('applications')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
            tab === 'applications' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Applications ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('exams')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
            tab === 'exams' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Learner Examinations ({exams.length})
        </button>
      </div>

      {tab === 'applications' ? (
        <>
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by application no, learner no, or applicant name..."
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
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <tr>
                    <th className="px-5 py-3">Application / Learner No</th>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Class / Blood</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Validity</th>
                    <th className="px-5 py-3 text-right">Workflow Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading applications...</td>
                    </tr>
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
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-slate-500">No learner applications found.</td>
                    </tr>
                  ) : (
                    items.map((ll) => (
                      <tr key={ll.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="font-mono font-medium text-blue-700">{ll.application_no}</div>
                          {ll.learner_number && (
                            <div className="font-mono text-[11px] text-slate-600">{ll.learner_number}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{ll.full_name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{ll.applicant_code}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                          <span className="font-mono font-medium">{ll.vehicle_class}</span> · {ll.blood_group}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusTag status={ll.verification_status} />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusTag status={ll.status} />
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {ll.expiry_date ? `${ll.issue_date} → ${ll.expiry_date}` : ll.applied_date}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openVerify(ll)}
                              title="Verify Documents"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <CheckSquare className="h-4 w-4" />
                            </button>
                            {ll.status !== 'Approved' && ll.status !== 'Rejected' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setExamTarget(ll);
                                  setExamDate(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
                                }}
                                title="Schedule Exam"
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                              >
                                <Calendar className="h-4 w-4" />
                              </button>
                            )}
                            {ll.status !== 'Approved' && (
                              <button
                                type="button"
                                onClick={() => handleDecision(ll, 'Approved')}
                                title="Approve Learner Licence"
                                className="rounded p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                              >
                                <CheckCircle className="h-4 w-4" />
                              </button>
                            )}
                            {ll.status !== 'Rejected' && ll.status !== 'Approved' && (
                              <button
                                type="button"
                                onClick={() => handleDecision(ll, 'Rejected')}
                                title="Reject Application"
                                className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setReceiptItem(ll)}
                              title="Printable Application Receipt"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Printer className="h-4 w-4" />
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
        </>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <tr>
                  <th className="px-5 py-3">Exam Code</th>
                  <th className="px-4 py-3">Application</th>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Schedule &amp; Center</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading examinations...</td>
                  </tr>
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
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-slate-500">No learner examinations scheduled.</td>
                  </tr>
                ) : exams.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono font-medium text-blue-700">{ex.exam_code}</td>
                    <td className="px-4 py-3 font-mono text-slate-700">{ex.ll_app_no}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{ex.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <div className="font-mono">{ex.scheduled_date} · {ex.scheduled_slot}</div>
                      <div className="text-[11px] text-slate-500">{ex.test_center} ({ex.examiner_name})</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-900">
                      {ex.score !== null ? `${ex.score} / ${ex.max_score}` : '—'}
                    </td>
                    <td className="px-4 py-3"><StatusTag status={ex.result} /></td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setResultTarget(ex);
                          setExamScore(ex.score !== null ? String(ex.score) : '85');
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

      {/* New Application Modal */}
      <Modal open={createOpen} title="New Learner Licence Application" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Applicant</label>
            <select
              required
              value={applicantId}
              onChange={(e) => setApplicantId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select applicant...</option>
              {applicants.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.applicant_code} — {a.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Class</label>
              <select
                value={vehicleClass}
                onChange={(e) => setVehicleClass(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="MCWG">MCWG (Two-Wheeler Geared)</option>
                <option value="MCWOG">MCWOG (Scooter)</option>
                <option value="LMV">LMV (Light Motor Vehicle)</option>
                <option value="LMV-TR">LMV-TR (Transport)</option>
                <option value="HMV">HMV (Heavy Motor Vehicle)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-medium text-slate-700 mb-2">Submitted Document Checklist</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={docId} onChange={(e) => setDocId(e.target.checked)} />
                <span>Identity Proof</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={docAddr} onChange={(e) => setDocAddr(e.target.checked)} />
                <span>Address Proof</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={docAge} onChange={(e) => setDocAge(e.target.checked)} />
                <span>Age Proof</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={docMed} onChange={(e) => setDocMed(e.target.checked)} />
                <span>Medical Fitness Certificate</span>
              </label>
            </div>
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

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
              Submit Application
            </button>
          </div>
        </form>
      </Modal>

      {/* Verify Checklist Modal */}
      <Modal
        open={Boolean(verifyItem)}
        title={`Document Verification · ${verifyItem?.application_no ?? ''}`}
        onClose={() => setVerifyItem(null)}
      >
        <form onSubmit={handleVerifySave} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={vId} onChange={(e) => setVId(e.target.checked)} />
              <span>ID Proof Verified</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={vAddr} onChange={(e) => setVAddr(e.target.checked)} />
              <span>Address Proof Verified</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={vAge} onChange={(e) => setVAge(e.target.checked)} />
              <span>Age Proof Verified</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={vMed} onChange={(e) => setVMed(e.target.checked)} />
              <span>Medical Cert Verified</span>
            </label>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Verification Outcome</label>
            <select
              value={vStatus}
              onChange={(e) => setVStatus(e.target.value as 'Pending' | 'Verified' | 'Discrepancy')}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="Pending">Pending</option>
              <option value="Verified">Verified</option>
              <option value="Discrepancy">Discrepancy</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Verification Notes</label>
            <input
              type="text"
              value={vRemarks}
              onChange={(e) => setVRemarks(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setVerifyItem(null)} className="rounded-md border border-slate-300 px-4 py-2 font-medium">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
              Save Verification
            </button>
          </div>
        </form>
      </Modal>

      {/* Schedule Exam Modal */}
      <Modal
        open={Boolean(examTarget)}
        title={`Schedule Learner Exam · ${examTarget?.application_no ?? ''}`}
        onClose={() => setExamTarget(null)}
      >
        <form onSubmit={handleScheduleExam} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Exam Date</label>
              <input
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Time Slot</label>
              <input
                type="text"
                required
                value={examSlot}
                onChange={(e) => setExamSlot(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Test Center</label>
            <input
              type="text"
              required
              value={testCenter}
              onChange={(e) => setTestCenter(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Examiner Name</label>
            <input
              type="text"
              required
              value={examinerName}
              onChange={(e) => setExaminerName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExamTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
              Schedule Exam
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Exam Result Modal */}
      <Modal
        open={Boolean(resultTarget)}
        title={`Record Exam Result · ${resultTarget?.exam_code ?? ''}`}
        onClose={() => setResultTarget(null)}
      >
        <form onSubmit={handleSaveExamResult} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Result</label>
              <select
                value={examResult}
                onChange={(e) => setExamResult(e.target.value as 'Passed' | 'Failed' | 'Absent')}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Passed">Passed</option>
                <option value="Failed">Failed</option>
                <option value="Absent">Absent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Score (0-100)</label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={examResult === 'Absent'}
                value={examScore}
                onChange={(e) => setExamScore(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Examiner Notes</label>
            <input
              type="text"
              value={examNotes}
              onChange={(e) => setExamNotes(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResultTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
              Save Result
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Application Receipt */}
      <Modal
        open={Boolean(receiptItem)}
        title="Learner Application Receipt"
        onClose={() => setReceiptItem(null)}
      >
        {receiptItem && (
          <div className="space-y-4 text-xs">
            <div className="border border-slate-300 rounded p-5 space-y-3 bg-white">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">RTO MANAGEMENT · LEARNER APPLICATION RECEIPT</div>
                </div>
                <span className="font-mono font-semibold text-blue-700">{receiptItem.application_no}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-slate-500 block">Applicant Name</span><span className="font-medium text-slate-900">{receiptItem.full_name}</span></div>
                <div><span className="text-slate-500 block">Applicant ID</span><span className="font-mono">{receiptItem.applicant_code}</span></div>
                <div><span className="text-slate-500 block">Vehicle Class</span><span className="font-mono">{receiptItem.vehicle_class}</span></div>
                <div><span className="text-slate-500 block">Blood Group</span><span className="font-mono">{receiptItem.blood_group}</span></div>
                <div><span className="text-slate-500 block">Applied Date</span><span className="font-mono">{receiptItem.applied_date}</span></div>
                <div><span className="text-slate-500 block">Status</span><span className="font-semibold">{receiptItem.status}</span></div>
                {receiptItem.learner_number && (
                  <div className="col-span-2"><span className="text-slate-500 block">Learner Licence Number</span><span className="font-mono font-semibold text-slate-900">{receiptItem.learner_number}</span></div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800"
              >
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
