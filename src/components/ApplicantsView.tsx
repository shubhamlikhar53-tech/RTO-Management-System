import React, { useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { Applicant, DrivingLicence, LearnerLicence, TrafficFine, Vehicle } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

interface ApplicantsViewProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

interface ApplicantProfileResponse {
  applicant: Applicant;
  learnerLicences: LearnerLicence[];
  drivingLicences: DrivingLicence[];
  vehicles: Vehicle[];
  fines: TrafficFine[];
}

export function ApplicantsView({ onToast }: ApplicantsViewProps) {
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [genderFilter, setGenderFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Applicant | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState<ApplicantProfileResponse | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Applicant | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadApplicants = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (genderFilter) params.set('gender', genderFilter);
      const res = await apiRequest<{ applicants: Applicant[] }>(`/api/applicants?${params.toString()}`);
      setApplicants(res.applicants);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load applicants.';
      setError(message);
      onToast('error', message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadApplicants, 150);
    return () => clearTimeout(t);
  }, [q, genderFilter]);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setDob('');
    setGender('Male');
    setPhone('');
    setEmail('');
    setAddress('');
    setFormOpen(true);
  };

  const openEdit = (item: Applicant) => {
    setEditing(item);
    setFullName(item.full_name);
    setDob(item.dob);
    setGender(item.gender);
    setPhone(item.phone);
    setEmail(item.email);
    setAddress(item.address);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { full_name: fullName, dob, gender, phone, email, address };
      if (editing) {
        await apiRequest(`/api/applicants/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onToast('success', 'Applicant record updated.');
      } else {
        await apiRequest('/api/applicants', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onToast('success', 'New applicant registered.');
      }
      setFormOpen(false);
      loadApplicants();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save applicant.');
    } finally {
      setSaving(false);
    }
  };

  const openProfile = async (id: number) => {
    try {
      const res = await apiRequest<ApplicantProfileResponse>(`/api/applicants/${id}`);
      setProfile(res);
      setProfileOpen(true);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load applicant profile.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/applicants/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', `Applicant ${deleteTarget.full_name} removed.`);
      setDeleteTarget(null);
      loadApplicants();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete applicant.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Applicant Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Register, search, edit, and inspect citizen profiles linked to licences and vehicles.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Register Applicant</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by applicant ID, name, phone, or email..."
            className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={genderFilter}
          onChange={(e) => setGenderFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Genders</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
          <option value="Other">Other</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-5 py-3">Applicant ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">DOB / Gender</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Records</th>
                <th className="px-4 py-3">Registered</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    Loading applicants...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center">
                    <div className="text-red-700 font-medium mb-2">{error}</div>
                    <button
                      type="button"
                      onClick={loadApplicants}
                      className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : applicants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No applicants match your current filter.
                  </td>
                </tr>
              ) : (
                applicants.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono text-blue-700 font-medium whitespace-nowrap">
                      {a.applicant_code}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div>{a.full_name}</div>
                      <div className="text-[11px] font-normal text-slate-500 truncate max-w-[240px]">{a.address}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      <span className="font-mono tabular-nums">{a.dob}</span> · {a.gender}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div className="font-mono tabular-nums">{a.phone}</div>
                      <div className="text-[11px] text-slate-500">{a.email}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {a.vehicle_count ?? 0} Veh · {a.ll_count ?? 0} LL · {a.dl_count ?? 0} DL
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {a.registration_date}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openProfile(a.id)}
                          title="View Profile"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          title="Edit Applicant"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(a)}
                          title="Delete Applicant"
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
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

      {/* Register / Edit Modal */}
      <Modal
        open={formOpen}
        title={editing ? `Edit Applicant (${editing.applicant_code})` : 'Register New Applicant'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Residential Address</label>
            <textarea
              required
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Applicant'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Profile Modal */}
      <Modal
        open={profileOpen}
        title={profile ? `${profile.applicant.full_name} · ${profile.applicant.applicant_code}` : 'Applicant Profile'}
        maxWidthClass="max-w-3xl"
        onClose={() => setProfileOpen(false)}
      >
        {profile && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-b border-slate-200 pb-4">
              <div>
                <span className="text-slate-500 block">Date of Birth / Gender</span>
                <span className="font-medium text-slate-900 font-mono">
                  {profile.applicant.dob} · {profile.applicant.gender}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Phone</span>
                <span className="font-medium text-slate-900 font-mono">{profile.applicant.phone}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Email</span>
                <span className="font-medium text-slate-900">{profile.applicant.email}</span>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <span className="text-slate-500 block">Address</span>
                <span className="font-medium text-slate-900">{profile.applicant.address}</span>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Licences ({profile.learnerLicences.length + profile.drivingLicences.length})</h4>
              {profile.learnerLicences.length === 0 && profile.drivingLicences.length === 0 ? (
                <p className="text-slate-500">No learner or driving licences recorded.</p>
              ) : (
                <div className="space-y-2">
                  {profile.learnerLicences.map((ll) => (
                    <div key={`ll-${ll.id}`} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2">
                      <div>
                        <span className="font-mono font-medium text-slate-900">{ll.learner_number ?? ll.application_no}</span>
                        <span className="text-slate-500 ml-2">Learner ({ll.vehicle_class})</span>
                      </div>
                      <StatusTag status={ll.status} />
                    </div>
                  ))}
                  {profile.drivingLicences.map((dl) => (
                    <div key={`dl-${dl.id}`} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2">
                      <div>
                        <span className="font-mono font-medium text-slate-900">{dl.licence_number ?? dl.application_no}</span>
                        <span className="text-slate-500 ml-2">Permanent DL ({dl.vehicle_class})</span>
                      </div>
                      <StatusTag status={dl.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Registered Vehicles ({profile.vehicles.length})</h4>
              {profile.vehicles.length === 0 ? (
                <p className="text-slate-500">No vehicles registered under this applicant.</p>
              ) : (
                <div className="space-y-2">
                  {profile.vehicles.map((v) => (
                    <div key={v.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{v.registration_number}</span>
                        <span className="text-slate-500 ml-2">
                          {v.make_model} · {v.fuel_type}
                        </span>
                      </div>
                      <StatusTag status={v.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Traffic Fines ({profile.fines.length})</h4>
              {profile.fines.length === 0 ? (
                <p className="text-slate-500">Clean violation history.</p>
              ) : (
                <div className="space-y-2">
                  {profile.fines.map((f) => (
                    <div key={f.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2">
                      <div>
                        <span className="font-mono font-medium text-slate-900">{f.fine_code}</span>
                        <span className="text-slate-500 ml-2">
                          {f.violation_type} · {f.registration_number} · ₹{f.fine_amount}
                        </span>
                      </div>
                      <StatusTag status={f.payment_status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Applicant Record"
        message={`Are you sure you want to permanently delete ${deleteTarget?.full_name} (${deleteTarget?.applicant_code})? This will also remove any linked licence applications.`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
