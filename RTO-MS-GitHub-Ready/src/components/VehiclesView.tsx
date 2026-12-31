import React, { useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, ArrowRightLeft } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { Applicant, InsuranceRecord, PucRecord, TrafficFine, Vehicle } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

interface VehiclesViewProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

interface VehicleDetailResponse {
  vehicle: Vehicle;
  ownershipHistory: Array<{
    id: number;
    previous_owner_name: string | null;
    new_owner_name: string;
    new_owner_code: string;
    transfer_date: string;
    transfer_reason: string;
  }>;
  insuranceRecords: InsuranceRecord[];
  pucRecords: PucRecord[];
  fines: TrafficFine[];
}

export function VehiclesView({ onToast }: VehiclesViewProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [q, setQ] = useState('');
  const [fuelFilter, setFuelFilter] = useState('');
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [saving, setSaving] = useState(false);

  const [regNo, setRegNo] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [vehicleType, setVehicleType] = useState('Sedan');
  const [makeModel, setMakeModel] = useState('');
  const [manufactureYear, setManufactureYear] = useState('2025');
  const [color, setColor] = useState('');
  const [fuelType, setFuelType] = useState<'Petrol' | 'Diesel' | 'Electric' | 'CNG' | 'Hybrid'>('Petrol');
  const [chassisNumber, setChassisNumber] = useState('');
  const [engineNumber, setEngineNumber] = useState('');
  const [regDate, setRegDate] = useState(new Date().toISOString().slice(0, 10));
  const [regValidity, setRegValidity] = useState('');
  const [vehStatus, setVehStatus] = useState<'Active' | 'Suspended' | 'Transferred' | 'Scrapped'>('Active');

  const [detail, setDetail] = useState<VehicleDetailResponse | null>(null);
  const [transferTarget, setTransferTarget] = useState<Vehicle | null>(null);
  const [newOwnerId, setNewOwnerId] = useState('');
  const [transferReason, setTransferReason] = useState('Private Sale Transfer');
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (fuelFilter) params.set('fuel_type', fuelFilter);
      if (vehicleTypeFilter) params.set('vehicle_type', vehicleTypeFilter);
      if (statusFilter) params.set('status', statusFilter);

      const [vResult, aResult] = await Promise.allSettled([
        apiRequest<{ vehicles: Vehicle[] }>(`/api/vehicles?${params.toString()}`),
        apiRequest<{ applicants: Applicant[] }>('/api/applicants'),
      ]);

      if (vResult.status === 'fulfilled') {
        setVehicles(vResult.value.vehicles);
      } else {
        const message =
          vResult.reason instanceof Error ? vResult.reason.message : 'Failed to load vehicles.';
        setError(message);
        onToast('error', message);
      }

      if (aResult.status === 'fulfilled') {
        setApplicants(aResult.value.applicants);
      } else {
        onToast(
          'error',
          aResult.reason instanceof Error ? aResult.reason.message : 'Failed to load applicant list.'
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load vehicles.';
      setError(message);
      onToast('error', message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadData, 150);
    return () => clearTimeout(t);
  }, [q, fuelFilter, vehicleTypeFilter, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setRegNo('');
    setOwnerId(applicants[0] ? String(applicants[0].id) : '');
    setVehicleType('Sedan');
    setMakeModel('');
    setManufactureYear('2025');
    setColor('');
    setFuelType('Petrol');
    setChassisNumber('');
    setEngineNumber('');
    const today = new Date().toISOString().slice(0, 10);
    const plus15 = new Date(Date.now() + 15 * 365 * 86400000).toISOString().slice(0, 10);
    setRegDate(today);
    setRegValidity(plus15);
    setVehStatus('Active');
    setFormOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setRegNo(v.registration_number);
    setOwnerId(String(v.applicant_id));
    setVehicleType(v.vehicle_type);
    setMakeModel(v.make_model);
    setManufactureYear(String(v.manufacture_year));
    setColor(v.color);
    setFuelType(v.fuel_type);
    setChassisNumber(v.chassis_number);
    setEngineNumber(v.engine_number);
    setRegDate(v.registration_date);
    setRegValidity(v.registration_validity);
    setVehStatus(v.status);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        registration_number: regNo,
        applicant_id: Number(ownerId),
        vehicle_type: vehicleType,
        make_model: makeModel,
        manufacture_year: Number(manufactureYear),
        color,
        fuel_type: fuelType,
        chassis_number: chassisNumber,
        engine_number: engineNumber,
        registration_date: regDate,
        registration_validity: regValidity,
        status: vehStatus,
      };
      if (editing) {
        await apiRequest(`/api/vehicles/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onToast('success', 'Vehicle record updated.');
      } else {
        await apiRequest('/api/vehicles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onToast('success', 'Vehicle registered and QR reference generated.');
      }
      setFormOpen(false);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id: number) => {
    try {
      const res = await apiRequest<VehicleDetailResponse>(`/api/vehicles/${id}`);
      setDetail(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load vehicle history.');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    try {
      await apiRequest(`/api/vehicles/${transferTarget.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          new_owner_id: Number(newOwnerId),
          transfer_reason: transferReason,
        }),
      });
      onToast('success', `Ownership transferred for ${transferTarget.registration_number}.`);
      setTransferTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Transfer failed.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/vehicles/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', `Vehicle ${deleteTarget.registration_number} deleted.`);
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
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Vehicle Registration</h1>
          <p className="mt-1 text-sm text-slate-600">
            Register vehicles, prevent duplicate plate/chassis numbers, manage ownership transfers, and inspect compliance.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Register Vehicle</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search registration, model, type, chassis, engine, or owner..."
            className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={fuelFilter}
          onChange={(e) => setFuelFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Fuel Types</option>
          <option value="Petrol">Petrol</option>
          <option value="Diesel">Diesel</option>
          <option value="Electric">Electric</option>
          <option value="CNG">CNG</option>
          <option value="Hybrid">Hybrid</option>
        </select>
        <select
          value={vehicleTypeFilter}
          onChange={(e) => setVehicleTypeFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Vehicle Types</option>
          <option value="Two Wheeler">Two Wheeler</option>
          <option value="Hatchback">Hatchback</option>
          <option value="Sedan">Sedan</option>
          <option value="SUV">SUV</option>
          <option value="Light Commercial">Light Commercial</option>
          <option value="Heavy Goods">Heavy Goods</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Suspended">Suspended</option>
          <option value="Transferred">Transferred</option>
          <option value="Scrapped">Scrapped</option>
        </select>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-5 py-3">Reg. Number</th>
                <th className="px-4 py-3">Vehicle &amp; Fuel</th>
                <th className="px-4 py-3">Registered Owner</th>
                <th className="px-4 py-3">Chassis / Engine</th>
                <th className="px-4 py-3">Validity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading vehicles...</td></tr>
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
              ) : vehicles.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">No vehicles found.</td></tr>
              ) : (
                vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono font-semibold text-blue-700 whitespace-nowrap">
                      {v.registration_number}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{v.make_model} ({v.manufacture_year})</div>
                      <div className="text-[11px] text-slate-500">{v.vehicle_type} · {v.fuel_type} · {v.color}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{v.owner_name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{v.owner_code}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      <div>C: {v.chassis_number}</div>
                      <div>E: {v.engine_number}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {v.registration_validity}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusTag status={v.status} /></td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openDetail(v.id)} title="View Details & History" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTransferTarget(v);
                            const other = applicants.find((a) => a.id !== v.applicant_id);
                            setNewOwnerId(other ? String(other.id) : '');
                          }}
                          title="Transfer Ownership"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <ArrowRightLeft className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => openEdit(v)} title="Edit Vehicle" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(v)} title="Delete Vehicle" className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700">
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

      {/* Register / Edit Vehicle Modal */}
      <Modal
        open={formOpen}
        title={editing ? `Edit Vehicle · ${editing.registration_number}` : 'Register New Vehicle'}
        maxWidthClass="max-w-2xl"
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registration Number</label>
              <input
                type="text"
                required
                placeholder="e.g. KA-01-MG-9102"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value.toUpperCase())}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registered Owner</label>
              <select
                required
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Type</label>
              <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Two Wheeler">Two Wheeler</option>
                <option value="Hatchback">Hatchback</option>
                <option value="Sedan">Sedan</option>
                <option value="SUV">SUV</option>
                <option value="Light Commercial">Light Commercial</option>
                <option value="Heavy Goods">Heavy Goods</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Make &amp; Model</label>
              <input type="text" required value={makeModel} onChange={(e) => setMakeModel(e.target.value)} placeholder="e.g. Hyundai Creta SX" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fuel Type</label>
              <select value={fuelType} onChange={(e) => setFuelType(e.target.value as Vehicle['fuel_type'])} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Petrol">Petrol</option>
                <option value="Diesel">Diesel</option>
                <option value="Electric">Electric</option>
                <option value="CNG">CNG</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Manufacture Year</label>
              <input type="number" required min={1950} max={2030} value={manufactureYear} onChange={(e) => setManufactureYear(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Color</label>
              <input type="text" required value={color} onChange={(e) => setColor(e.target.value)} placeholder="e.g. Pearl White" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select value={vehStatus} onChange={(e) => setVehStatus(e.target.value as Vehicle['status'])} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
                <option value="Transferred">Transferred</option>
                <option value="Scrapped">Scrapped</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Chassis Number</label>
              <input type="text" required value={chassisNumber} onChange={(e) => setChassisNumber(e.target.value.toUpperCase())} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Engine Number</label>
              <input type="text" required value={engineNumber} onChange={(e) => setEngineNumber(e.target.value.toUpperCase())} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registration Date</label>
              <input type="date" required value={regDate} onChange={(e) => setRegDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registration Validity</label>
              <input type="date" required value={regValidity} onChange={(e) => setRegValidity(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Vehicle'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Vehicle Detail & Ownership History */}
      <Modal
        open={Boolean(detail)}
        title={detail ? `${detail.vehicle.registration_number} · ${detail.vehicle.make_model}` : 'Vehicle Details'}
        maxWidthClass="max-w-3xl"
        onClose={() => setDetail(null)}
      >
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-b border-slate-200 pb-4">
              <div><span className="text-slate-500 block">Owner</span><span className="font-semibold text-slate-900">{detail.vehicle.owner_name}</span></div>
              <div><span className="text-slate-500 block">Chassis No</span><span className="font-mono">{detail.vehicle.chassis_number}</span></div>
              <div><span className="text-slate-500 block">Engine No</span><span className="font-mono">{detail.vehicle.engine_number}</span></div>
              <div><span className="text-slate-500 block">Fuel / Class</span><span>{detail.vehicle.fuel_type} · {detail.vehicle.vehicle_type}</span></div>
              <div><span className="text-slate-500 block">Reg. Date</span><span className="font-mono">{detail.vehicle.registration_date}</span></div>
              <div><span className="text-slate-500 block">Valid Until</span><span className="font-mono">{detail.vehicle.registration_validity}</span></div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Ownership History ({detail.ownershipHistory.length})</h4>
              <div className="space-y-2">
                {detail.ownershipHistory.map((oh) => (
                  <div key={oh.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2">
                    <div>
                      <span className="font-medium text-slate-900">
                        {oh.previous_owner_name ? `${oh.previous_owner_name} → ${oh.new_owner_name}` : `Initial Owner: ${oh.new_owner_name}`}
                      </span>
                      <div className="text-[11px] text-slate-500">{oh.transfer_reason}</div>
                    </div>
                    <span className="font-mono text-slate-600">{oh.transfer_date}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="font-semibold text-slate-900 mb-2">Insurance ({detail.insuranceRecords.length})</h4>
                {detail.insuranceRecords.map((ir) => (
                  <div key={ir.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2 mb-1.5">
                    <div>
                      <div className="font-mono font-medium">{ir.policy_number}</div>
                      <div className="text-[11px] text-slate-500">{ir.provider_name} · Exp {ir.expiry_date}</div>
                    </div>
                    <StatusTag status={ir.status} />
                  </div>
                ))}
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 mb-2">PUC Certificates ({detail.pucRecords.length})</h4>
                {detail.pucRecords.map((pr) => (
                  <div key={pr.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2 mb-1.5">
                    <div>
                      <div className="font-mono font-medium">{pr.certificate_number}</div>
                      <div className="text-[11px] text-slate-500">CO {pr.co_level}% · Exp {pr.expiry_date}</div>
                    </div>
                    <StatusTag status={pr.emission_status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Transfer Ownership Modal */}
      <Modal
        open={Boolean(transferTarget)}
        title={`Transfer Ownership · ${transferTarget?.registration_number ?? ''}`}
        onClose={() => setTransferTarget(null)}
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Owner (Registered Applicant)</label>
            <select required value={newOwnerId} onChange={(e) => setNewOwnerId(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Select new owner...</option>
              {applicants
                .filter((a) => a.id !== transferTarget?.applicant_id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.applicant_code} — {a.full_name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Transfer Reason</label>
            <input type="text" required value={transferReason} onChange={(e) => setTransferReason(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTransferTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">Confirm Transfer</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Vehicle Record"
        message={`Delete vehicle ${deleteTarget?.registration_number} (${deleteTarget?.make_model})? Linked insurance, PUC, and QR records will also be removed.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
