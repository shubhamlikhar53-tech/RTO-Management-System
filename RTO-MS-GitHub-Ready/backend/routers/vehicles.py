from datetime import datetime, timedelta
import secrets
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, text
from sqlalchemy.orm import aliased
from backend.database import iso_today
from backend.models import Applicant, InsuranceRecord, OwnershipHistory, Payment, PucRecord, QrReference, TrafficFine, Vehicle
from backend.schemas import TransferOwnerIn, VehicleIn
from backend.security import DbSession, OfficerAdmin, StaffAdmin, get_current_admin
from backend.services import apply_search, delete_with_audit, ensure_unique, flatten_rows, get_or_404, log_activity, to_dict

router = APIRouter(prefix="/api/vehicles", tags=["vehicles"], dependencies=[Depends(get_current_admin)])


@router.get("")
def list_vehicles(db: DbSession, q: str = Query(default=""), fuel_type: str = Query(default=""), status_filter: str = Query(default="", alias="status"), vehicle_type: str = Query(default="")):
    stmt = (
        select(
            Vehicle, Applicant.full_name.label("owner_name"), Applicant.applicant_code.label("owner_code"), Applicant.phone.label("owner_phone"), QrReference.qr_token,
            select(InsuranceRecord.status).where(InsuranceRecord.vehicle_id == Vehicle.id).order_by(InsuranceRecord.expiry_date.desc()).limit(1).correlate(Vehicle).scalar_subquery().label("insurance_status"),
            select(PucRecord.emission_status).where(PucRecord.vehicle_id == Vehicle.id).order_by(PucRecord.expiry_date.desc()).limit(1).correlate(Vehicle).scalar_subquery().label("puc_status"),
        )
        .join(Applicant, Applicant.id == Vehicle.applicant_id)
        .outerjoin(QrReference, QrReference.vehicle_id == Vehicle.id)
    )
    stmt = apply_search(stmt, [Vehicle.registration_number, Vehicle.make_model, Vehicle.vehicle_type, Vehicle.chassis_number, Vehicle.engine_number, Applicant.full_name, Applicant.applicant_code], q)
    if fuel_type.strip() in {"Petrol", "Diesel", "Electric", "CNG", "Hybrid"}:
        stmt = stmt.where(Vehicle.fuel_type == fuel_type.strip())
    if status_filter.strip() in {"Active", "Suspended", "Transferred", "Scrapped"}:
        stmt = stmt.where(Vehicle.status == status_filter.strip())
    if vehicle_type.strip():
        stmt = stmt.where(Vehicle.vehicle_type == vehicle_type.strip())
    return {"vehicles": flatten_rows(db.execute(stmt.order_by(Vehicle.id.desc())).all())}


@router.get("/{vehicle_id}")
def get_vehicle_detail(vehicle_id: int, db: DbSession):
    row = db.execute(select(Vehicle, Applicant.full_name.label("owner_name"), Applicant.applicant_code.label("owner_code"), Applicant.phone.label("owner_phone"), Applicant.email.label("owner_email")).join(Applicant, Applicant.id == Vehicle.applicant_id).where(Vehicle.id == vehicle_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    prev_a, curr_a = aliased(Applicant), aliased(Applicant)
    ownership = db.execute(select(OwnershipHistory, prev_a.full_name.label("previous_owner_name"), curr_a.full_name.label("new_owner_name"), curr_a.applicant_code.label("new_owner_code")).outerjoin(prev_a, prev_a.id == OwnershipHistory.previous_owner_id).join(curr_a, curr_a.id == OwnershipHistory.new_owner_id).where(OwnershipHistory.vehicle_id == vehicle_id).order_by(OwnershipHistory.transfer_date.desc(), OwnershipHistory.id.desc())).all()
    return {
        "vehicle": flatten_rows([row])[0],
        "ownershipHistory": flatten_rows(ownership),
        "insuranceRecords": [to_dict(x) for x in db.scalars(select(InsuranceRecord).where(InsuranceRecord.vehicle_id == vehicle_id).order_by(InsuranceRecord.expiry_date.desc())).all()],
        "pucRecords": [to_dict(x) for x in db.scalars(select(PucRecord).where(PucRecord.vehicle_id == vehicle_id).order_by(PucRecord.expiry_date.desc())).all()],
        "fines": [to_dict(x) for x in db.scalars(select(TrafficFine).where(TrafficFine.vehicle_id == vehicle_id).order_by(TrafficFine.id.desc())).all()],
        "qr": to_dict(db.scalar(select(QrReference).where(QrReference.vehicle_id == vehicle_id))) or None,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_vehicle(body: VehicleIn, admin: StaffAdmin, db: DbSession):
    if not body.applicant_id:
        raise HTTPException(status_code=400, detail="All vehicle registration fields are required.")
    owner = get_or_404(db, Applicant, int(body.applicant_id), "Selected owner applicant not found.")
    reg_no, chassis, engine = body.registration_number.strip().upper(), body.chassis_number.strip().upper(), body.engine_number.strip().upper()
    ensure_unique(db, Vehicle, Vehicle.registration_number == reg_no, f"Duplicate registration number: {reg_no} is already registered.")
    ensure_unique(db, Vehicle, (Vehicle.chassis_number == chassis) | (Vehicle.engine_number == engine), "Duplicate chassis number or engine number detected.")

    reg_date = (body.registration_date or "").strip() or iso_today(0)
    reg_val = (body.registration_validity or "").strip() or (datetime.fromisoformat(reg_date) + timedelta(days=15 * 365)).date().isoformat()
    vehicle = Vehicle(
        registration_number=reg_no, applicant_id=owner.id, vehicle_type=body.vehicle_type.strip(), make_model=body.make_model.strip(),
        manufacture_year=body.manufacture_year, color=body.color.strip(), fuel_type=body.fuel_type, chassis_number=chassis,
        engine_number=engine, registration_date=reg_date, registration_validity=reg_val, status="Active",
    )
    db.add(vehicle)
    db.flush()
    db.add(OwnershipHistory(vehicle_id=vehicle.id, previous_owner_id=None, new_owner_id=owner.id, transfer_date=reg_date, transfer_reason="Initial Vehicle Registration", recorded_by=admin.id))
    db.add(QrReference(vehicle_id=vehicle.id, qr_token=f"RTO-QR-{secrets.token_hex(8).upper()}", is_active=1))
    log_activity(db, admin.id, admin.username, "Registered Vehicle", "Vehicles", reg_no, f"{vehicle.make_model} ({owner.full_name})")
    db.commit()
    db.refresh(vehicle)
    return {"vehicle": to_dict(vehicle)}


@router.put("/{vehicle_id}")
def update_vehicle(vehicle_id: int, body: VehicleIn, admin: OfficerAdmin, db: DbSession):
    vehicle = get_or_404(db, Vehicle, vehicle_id, "Vehicle not found.")
    if not (body.registration_validity or "").strip():
        raise HTTPException(status_code=400, detail="All vehicle fields are required.")
    applicant_id = int(body.applicant_id) if body.applicant_id not in (None, "") else vehicle.applicant_id
    owner = get_or_404(db, Applicant, applicant_id, "Selected owner applicant not found.")
    reg_no, chassis, engine = body.registration_number.strip().upper(), body.chassis_number.strip().upper(), body.engine_number.strip().upper()
    ensure_unique(db, Vehicle, ((Vehicle.registration_number == reg_no) | (Vehicle.chassis_number == chassis) | (Vehicle.engine_number == engine)) & (Vehicle.id != vehicle_id), "Duplicate registration, chassis, or engine number with another vehicle.")

    prev_owner_id = vehicle.applicant_id
    vehicle.registration_number, vehicle.applicant_id, vehicle.vehicle_type, vehicle.make_model = reg_no, applicant_id, body.vehicle_type.strip(), body.make_model.strip()
    vehicle.manufacture_year, vehicle.color, vehicle.fuel_type, vehicle.chassis_number, vehicle.engine_number = body.manufacture_year, body.color.strip(), body.fuel_type, chassis, engine
    vehicle.registration_date, vehicle.registration_validity, vehicle.status = (body.registration_date or vehicle.registration_date).strip(), body.registration_validity.strip(), body.status
    vehicle.updated_at = db.scalar(text("SELECT datetime('now')"))
    if applicant_id != prev_owner_id:
        db.add(OwnershipHistory(vehicle_id=vehicle.id, previous_owner_id=prev_owner_id, new_owner_id=applicant_id, transfer_date=iso_today(0), transfer_reason="Owner updated via Vehicle Edit", recorded_by=admin.id))
    log_activity(db, admin.id, admin.username, "Updated Vehicle", "Vehicles", reg_no, f"{vehicle.make_model} ({owner.full_name})")
    db.commit()
    db.refresh(vehicle)
    return {"vehicle": to_dict(vehicle)}


@router.post("/{vehicle_id}/transfer")
def transfer_ownership(vehicle_id: int, body: TransferOwnerIn, admin: OfficerAdmin, db: DbSession):
    vehicle = get_or_404(db, Vehicle, vehicle_id, "Vehicle not found.")
    if vehicle.applicant_id == body.new_owner_id:
        raise HTTPException(status_code=400, detail="New owner must be different from current owner.")
    new_owner = get_or_404(db, Applicant, body.new_owner_id, "Target applicant not found.")
    prev_id = vehicle.applicant_id
    vehicle.applicant_id, vehicle.updated_at = new_owner.id, db.scalar(text("SELECT datetime('now')"))
    db.add(OwnershipHistory(vehicle_id=vehicle.id, previous_owner_id=prev_id, new_owner_id=new_owner.id, transfer_date=iso_today(0), transfer_reason=body.transfer_reason.strip() or "Ownership Transfer Approved", recorded_by=admin.id))
    log_activity(db, admin.id, admin.username, "Transferred Ownership", "Vehicles", vehicle.registration_number, f"Transferred to {new_owner.full_name}")
    db.commit()
    return {"ok": True}


@router.delete("/{vehicle_id}")
def delete_vehicle(vehicle_id: int, admin: OfficerAdmin, db: DbSession):
    vehicle = get_or_404(db, Vehicle, vehicle_id, "Vehicle not found.")
    if db.scalar(select(func.count(Payment.id)).join(TrafficFine, TrafficFine.id == Payment.fine_id).where(TrafficFine.vehicle_id == vehicle_id)):
        raise HTTPException(status_code=409, detail=f"Cannot delete {vehicle.registration_number} because it has linked payment audit records. Mark status as Scrapped instead.")
    fine_cnt = db.scalar(select(func.count(TrafficFine.id)).where(TrafficFine.vehicle_id == vehicle_id)) or 0
    if fine_cnt:
        raise HTTPException(status_code=409, detail=f"Cannot delete {vehicle.registration_number} because it has {fine_cnt} linked traffic fine(s). Resolve or remove fines first, or mark status as Scrapped.")
    return delete_with_audit(db, admin, Vehicle, vehicle_id, "Vehicle not found.", "Deleted Vehicle", "Vehicles", "registration_number")
