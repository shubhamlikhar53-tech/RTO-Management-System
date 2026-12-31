from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select, text
from backend.models import Applicant, DrivingLicence, LearnerLicence, LicenceExamination, OwnershipHistory, TrafficFine, Vehicle
from backend.schemas import ApplicantIn
from backend.security import DbSession, OfficerAdmin, StaffAdmin, get_current_admin
from backend.services import apply_search, ensure_unique, flatten_rows, get_or_404, log_activity, next_sequence_code, to_dict

router = APIRouter(prefix="/api/applicants", tags=["applicants"], dependencies=[Depends(get_current_admin)])


@router.get("")
def list_applicants(db: DbSession, q: str = Query(default=""), gender: str = Query(default="")):
    stmt = select(
        Applicant,
        select(func.count(Vehicle.id)).where(Vehicle.applicant_id == Applicant.id).correlate(Applicant).scalar_subquery().label("vehicle_count"),
        select(func.count(LearnerLicence.id)).where(LearnerLicence.applicant_id == Applicant.id).correlate(Applicant).scalar_subquery().label("ll_count"),
        select(func.count(DrivingLicence.id)).where(DrivingLicence.applicant_id == Applicant.id).correlate(Applicant).scalar_subquery().label("dl_count"),
    )
    stmt = apply_search(stmt, [Applicant.full_name, Applicant.applicant_code, Applicant.phone, Applicant.email], q)
    if gender.strip() in {"Male", "Female", "Other"}:
        stmt = stmt.where(Applicant.gender == gender.strip())
    return {"applicants": flatten_rows(db.execute(stmt.order_by(Applicant.id.desc())).all())}


@router.get("/{applicant_id}")
def get_applicant_profile(applicant_id: int, db: DbSession):
    applicant = get_or_404(db, Applicant, applicant_id, "Applicant not found.")
    ll = db.scalars(select(LearnerLicence).where(LearnerLicence.applicant_id == applicant_id).order_by(LearnerLicence.id.desc())).all()
    dl = db.scalars(select(DrivingLicence).where(DrivingLicence.applicant_id == applicant_id).order_by(DrivingLicence.id.desc())).all()
    vehicles = db.scalars(select(Vehicle).where(Vehicle.applicant_id == applicant_id).order_by(Vehicle.id.desc())).all()
    fines = db.execute(select(TrafficFine, Vehicle.registration_number).join(Vehicle, Vehicle.id == TrafficFine.vehicle_id).where(Vehicle.applicant_id == applicant_id).order_by(TrafficFine.id.desc())).all()
    return {"applicant": to_dict(applicant), "learnerLicences": [to_dict(x) for x in ll], "drivingLicences": [to_dict(x) for x in dl], "vehicles": [to_dict(x) for x in vehicles], "fines": flatten_rows(fines)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_applicant(body: ApplicantIn, admin: StaffAdmin, db: DbSession):
    ensure_unique(db, Applicant, Applicant.email == body.email, "An applicant with this email address already exists.")
    code = next_sequence_code(db, Applicant, Applicant.applicant_code, f"APP-{datetime.now(timezone.utc).year}")
    applicant = Applicant(applicant_code=code, **body.model_dump())
    db.add(applicant)
    db.flush()
    log_activity(db, admin.id, admin.username, "Registered Applicant", "Applicants", code, body.full_name)
    db.commit()
    db.refresh(applicant)
    return {"applicant": to_dict(applicant)}


@router.put("/{applicant_id}")
def update_applicant(applicant_id: int, body: ApplicantIn, admin: StaffAdmin, db: DbSession):
    applicant = get_or_404(db, Applicant, applicant_id, "Applicant not found.")
    ensure_unique(db, Applicant, (Applicant.email == body.email) & (Applicant.id != applicant_id), "Another applicant already uses this email address.")
    for k, v in body.model_dump().items():
        setattr(applicant, k, v)
    applicant.updated_at = db.scalar(text("SELECT datetime('now')"))
    log_activity(db, admin.id, admin.username, "Updated Applicant", "Applicants", applicant.applicant_code, body.full_name)
    db.commit()
    db.refresh(applicant)
    return {"applicant": to_dict(applicant)}


@router.delete("/{applicant_id}")
def delete_applicant(applicant_id: int, admin: OfficerAdmin, db: DbSession):
    applicant = get_or_404(db, Applicant, applicant_id, "Applicant not found.")
    veh_cnt = db.scalar(select(func.count(Vehicle.id)).where(Vehicle.applicant_id == applicant_id)) or 0
    if veh_cnt:
        raise HTTPException(status_code=409, detail=f"Cannot delete applicant {applicant.full_name} because they own {veh_cnt} registered vehicle(s). Transfer or remove vehicles first.")
    if db.scalar(select(func.count(OwnershipHistory.id)).where(OwnershipHistory.new_owner_id == applicant_id)):
        raise HTTPException(status_code=409, detail=f"Cannot delete applicant {applicant.full_name} because they appear in vehicle ownership transfer history.")
    dl_cnt = db.scalar(select(func.count(DrivingLicence.id)).where(DrivingLicence.applicant_id == applicant_id)) or 0
    if dl_cnt:
        raise HTTPException(status_code=409, detail=f"Cannot delete applicant {applicant.full_name} because they have {dl_cnt} linked permanent driving licence record(s).")
    if db.scalar(select(func.count(DrivingLicence.id)).join(LearnerLicence, LearnerLicence.id == DrivingLicence.learner_licence_id).where(LearnerLicence.applicant_id == applicant_id)):
        raise HTTPException(status_code=409, detail=f"Cannot delete applicant {applicant.full_name} because their learner licence is referenced by a permanent driving licence.")

    db.execute(delete(LicenceExamination).where(LicenceExamination.applicant_id == applicant_id))
    db.execute(delete(LearnerLicence).where(LearnerLicence.applicant_id == applicant_id))
    db.delete(applicant)
    log_activity(db, admin.id, admin.username, "Deleted Applicant", "Applicants", applicant.applicant_code, applicant.full_name)
    db.commit()
    return {"ok": True}
