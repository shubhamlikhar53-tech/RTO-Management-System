from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from backend.database import sync_compliance_statuses
from backend.models import Applicant, InsuranceRecord, PucRecord, Vehicle
from backend.schemas import InsuranceIn, PucIn
from backend.security import ComplianceWriter, DbSession, InspectorAdmin, OfficerAdmin, StaffAdmin, get_current_admin
from backend.services import apply_search, delete_with_audit, ensure_unique, flatten_rows, get_or_404, log_activity, to_dict

router = APIRouter(prefix="/api/compliance", tags=["compliance"], dependencies=[Depends(get_current_admin)])


@router.get("/insurance")
def list_insurance(db: DbSession, q: str = Query(default=""), status_filter: str = Query(default="", alias="status")):
    sync_compliance_statuses(db)
    stmt = select(InsuranceRecord, Vehicle.registration_number, Vehicle.make_model, Applicant.full_name.label("owner_name")).join(Vehicle, Vehicle.id == InsuranceRecord.vehicle_id).join(Applicant, Applicant.id == Vehicle.applicant_id)
    stmt = apply_search(stmt, [InsuranceRecord.policy_number, InsuranceRecord.provider_name, Vehicle.registration_number, Applicant.full_name], q)
    if status_filter.strip() in {"Active", "Expiring Soon", "Expired"}:
        stmt = stmt.where(InsuranceRecord.status == status_filter.strip())
    return {"insuranceRecords": flatten_rows(db.execute(stmt.order_by(InsuranceRecord.expiry_date.asc(), InsuranceRecord.id.desc())).all())}


@router.post("/insurance", status_code=status.HTTP_201_CREATED)
def create_insurance(body: InsuranceIn, admin: StaffAdmin, db: DbSession):
    vehicle = get_or_404(db, Vehicle, int(body.vehicle_id or 0), "Vehicle not found.")
    policy_no = body.policy_number.strip().upper()
    ensure_unique(db, InsuranceRecord, InsuranceRecord.policy_number == policy_no, "Policy number already exists.")
    rec = InsuranceRecord(vehicle_id=vehicle.id, provider_name=body.provider_name.strip(), policy_number=policy_no, coverage_type=body.coverage_type.strip() or "Comprehensive", premium_amount=body.premium_amount, start_date=body.start_date.strip(), expiry_date=body.expiry_date.strip())
    db.add(rec)
    db.flush()
    log_activity(db, admin.id, admin.username, "Added Insurance Policy", "Insurance", policy_no, vehicle.registration_number)
    sync_compliance_statuses(db)
    db.refresh(rec)
    return {"insurance": to_dict(rec)}


@router.put("/insurance/{record_id}")
def update_insurance(record_id: int, body: InsuranceIn, admin: OfficerAdmin, db: DbSession):
    rec = get_or_404(db, InsuranceRecord, record_id, "Insurance record not found.")
    policy_no = body.policy_number.strip().upper()
    ensure_unique(db, InsuranceRecord, (InsuranceRecord.policy_number == policy_no) & (InsuranceRecord.id != record_id), "Another insurance record already uses this policy number.")
    rec.provider_name, rec.policy_number, rec.coverage_type, rec.premium_amount, rec.start_date, rec.expiry_date = body.provider_name.strip(), policy_no, body.coverage_type.strip() or "Comprehensive", body.premium_amount, body.start_date.strip(), body.expiry_date.strip()
    log_activity(db, admin.id, admin.username, "Updated Insurance Policy", "Insurance", policy_no, rec.provider_name)
    sync_compliance_statuses(db)
    db.refresh(rec)
    return {"insurance": to_dict(rec)}


@router.delete("/insurance/{record_id}")
def delete_insurance(record_id: int, admin: OfficerAdmin, db: DbSession):
    return delete_with_audit(db, admin, InsuranceRecord, record_id, "Insurance record not found.", "Deleted Insurance Policy", "Insurance", "policy_number")


@router.get("/puc")
def list_puc(db: DbSession, q: str = Query(default=""), status_filter: str = Query(default="", alias="status")):
    sync_compliance_statuses(db)
    stmt = select(PucRecord, Vehicle.registration_number, Vehicle.make_model, Vehicle.fuel_type, Applicant.full_name.label("owner_name")).join(Vehicle, Vehicle.id == PucRecord.vehicle_id).join(Applicant, Applicant.id == Vehicle.applicant_id)
    stmt = apply_search(stmt, [PucRecord.certificate_number, PucRecord.testing_center, Vehicle.registration_number], q)
    if status_filter.strip() in {"Valid", "Expiring Soon", "Expired", "Failed"}:
        stmt = stmt.where(PucRecord.emission_status == status_filter.strip())
    return {"pucRecords": flatten_rows(db.execute(stmt.order_by(PucRecord.expiry_date.asc(), PucRecord.id.desc())).all())}


@router.post("/puc", status_code=status.HTTP_201_CREATED)
def create_puc(body: PucIn, admin: ComplianceWriter, db: DbSession):
    vehicle = get_or_404(db, Vehicle, int(body.vehicle_id or 0), "Vehicle not found.")
    cert_no = body.certificate_number.strip().upper()
    ensure_unique(db, PucRecord, PucRecord.certificate_number == cert_no, "PUC certificate number already exists.")
    rec = PucRecord(vehicle_id=vehicle.id, certificate_number=cert_no, testing_center=body.testing_center.strip(), co_level=body.co_level, hc_level=body.hc_level, issue_date=body.issue_date.strip(), expiry_date=body.expiry_date.strip(), emission_status="Failed" if body.emission_status.strip() == "Failed" else "Valid")
    db.add(rec)
    db.flush()
    log_activity(db, admin.id, admin.username, "Issued PUC Certificate", "PUC", cert_no, vehicle.registration_number)
    sync_compliance_statuses(db)
    db.refresh(rec)
    return {"puc": to_dict(rec)}


@router.put("/puc/{record_id}")
def update_puc(record_id: int, body: PucIn, admin: InspectorAdmin, db: DbSession):
    rec = get_or_404(db, PucRecord, record_id, "PUC record not found.")
    cert_no = body.certificate_number.strip().upper()
    ensure_unique(db, PucRecord, (PucRecord.certificate_number == cert_no) & (PucRecord.id != record_id), "Another PUC record already uses this certificate number.")
    rec.certificate_number, rec.testing_center, rec.co_level, rec.hc_level, rec.issue_date, rec.expiry_date = cert_no, body.testing_center.strip(), body.co_level, body.hc_level, body.issue_date.strip(), body.expiry_date.strip()
    rec.emission_status = "Failed" if body.emission_status.strip() == "Failed" else "Valid"
    log_activity(db, admin.id, admin.username, "Updated PUC Certificate", "PUC", cert_no, rec.testing_center)
    sync_compliance_statuses(db)
    db.refresh(rec)
    return {"puc": to_dict(rec)}


@router.delete("/puc/{record_id}")
def delete_puc(record_id: int, admin: OfficerAdmin, db: DbSession):
    return delete_with_audit(db, admin, PucRecord, record_id, "PUC record not found.", "Deleted PUC Certificate", "PUC", "certificate_number")
