from datetime import datetime, timezone
import os
from pathlib import Path
import secrets
import time
from typing import Any
from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Response, status
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import delete, func, select, text, update
from backend.config import settings
from backend.database import engine, iso_today, sync_compliance_statuses
from backend.models import (
    ActivityLog, Admin, AdminSession, Applicant, DrivingLicence, InsuranceRecord,
    LearnerLicence, LicenceExamination, Notification, OwnershipHistory, Payment,
    PucRecord, QrReference, TrafficFine, Vehicle,
)
from backend.schemas import AdminUserCreate, AdminUserUpdate, QrStatusIn
from backend.security import CurrentAdmin, DbSession, InspectorAdmin, OfficerAdmin, SuperAdmin, hash_password
from backend.services import apply_search, build_report_pdf, ensure_unique, flatten_rows, generate_qr_data_url, get_or_404, log_activity, to_dict

router = APIRouter(prefix="/api", tags=["qr-reports-admin"])


@router.get("/qr/verify/{token}")
def verify_qr_public(token: str, db: DbSession):
    sync_compliance_statuses(db)
    cleaned = token.strip()
    if not cleaned or len(cleaned) > 80:
        raise HTTPException(status_code=400, detail="Invalid QR verification token.")
    row = db.execute(
        select(
            QrReference.id.label("qr_id"), QrReference.qr_token, QrReference.scan_count, QrReference.is_active,
            Vehicle.id.label("vehicle_id"), Vehicle.registration_number, Vehicle.vehicle_type, Vehicle.make_model,
            Vehicle.manufacture_year, Vehicle.color, Vehicle.fuel_type, Vehicle.registration_date, Vehicle.registration_validity, Vehicle.status.label("vehicle_status"),
        ).join(Vehicle, Vehicle.id == QrReference.vehicle_id).where(QrReference.qr_token == cleaned)
    ).mappings().first()
    if not row or row["is_active"] != 1:
        raise HTTPException(status_code=404, detail="QR reference not found or deactivated.")

    qr_obj = db.get(QrReference, row["qr_id"])
    qr_obj.scan_count += 1
    qr_obj.last_scanned_at = db.scalar(text("SELECT datetime('now')"))
    ins = db.execute(select(InsuranceRecord.provider_name, InsuranceRecord.coverage_type, InsuranceRecord.expiry_date, InsuranceRecord.status).where(InsuranceRecord.vehicle_id == row["vehicle_id"]).order_by(InsuranceRecord.expiry_date.desc()).limit(1)).mappings().first()
    puc = db.execute(select(PucRecord.certificate_number, PucRecord.expiry_date, PucRecord.emission_status).where(PucRecord.vehicle_id == row["vehicle_id"]).order_by(PucRecord.expiry_date.desc()).limit(1)).mappings().first()
    fine_agg = db.execute(select(func.count(TrafficFine.id).label("cnt"), func.coalesce(func.sum(TrafficFine.fine_amount), 0).label("total")).where(TrafficFine.vehicle_id == row["vehicle_id"], TrafficFine.payment_status == "Unpaid")).mappings().one()
    db.commit()
    return {"publicRecord": {
        "qr_token": row["qr_token"], "registration_number": row["registration_number"], "vehicle_type": row["vehicle_type"],
        "make_model": row["make_model"], "manufacture_year": row["manufacture_year"], "color": row["color"], "fuel_type": row["fuel_type"],
        "registration_date": row["registration_date"], "registration_validity": row["registration_validity"], "vehicle_status": row["vehicle_status"],
        "insurance": dict(ins) if ins else None, "puc": dict(puc) if puc else None,
        "unpaid_fines_count": fine_agg["cnt"], "unpaid_fines_amount": float(fine_agg["total"]), "scan_count": qr_obj.scan_count,
        "privacy_notice": "Public QR verification hides personal owner details for privacy protection.",
    }}


@router.get("/qr")
def list_qr_records(_admin: CurrentAdmin, db: DbSession):
    rows = flatten_rows(db.execute(select(QrReference, Vehicle.registration_number, Vehicle.make_model, Vehicle.vehicle_type, Vehicle.fuel_type, Vehicle.status.label("vehicle_status")).join(Vehicle, Vehicle.id == QrReference.vehicle_id).order_by(Vehicle.id.desc())).all())
    for item in rows:
        item["qr_payload"], item["qr_data_url"] = generate_qr_data_url(item["qr_token"])
    return {"qrRecords": rows}


@router.post("/qr/generate/{vehicle_id}")
def regenerate_qr(vehicle_id: int, admin: InspectorAdmin, db: DbSession):
    vehicle = get_or_404(db, Vehicle, vehicle_id, "Vehicle not found.")
    new_token = f"RTO-QR-{secrets.token_hex(8).upper()}"
    qr_obj = db.scalar(select(QrReference).where(QrReference.vehicle_id == vehicle_id))
    if qr_obj:
        qr_obj.qr_token, qr_obj.issued_at, qr_obj.is_active = new_token, db.scalar(text("SELECT datetime('now')")), 1
    else:
        db.add(QrReference(vehicle_id=vehicle_id, qr_token=new_token, is_active=1))
    payload, data_url = generate_qr_data_url(new_token)
    log_activity(db, admin.id, admin.username, "Generated Vehicle QR", "QR System", vehicle.registration_number, new_token)
    db.commit()
    return {"qr_token": new_token, "qr_payload": payload, "qr_data_url": data_url}


@router.patch("/qr/{vehicle_id}/status")
def toggle_qr_status(vehicle_id: int, body: QrStatusIn, admin: InspectorAdmin, db: DbSession):
    vehicle = get_or_404(db, Vehicle, vehicle_id, "Vehicle not found.")
    qr_obj = db.scalar(select(QrReference).where(QrReference.vehicle_id == vehicle_id))
    if not qr_obj:
        raise HTTPException(status_code=404, detail="QR reference not found for this vehicle.")
    next_active = int(bool(body.is_active)) if body.is_active is not None else (0 if qr_obj.is_active == 1 else 1)
    qr_obj.is_active = next_active
    log_activity(db, admin.id, admin.username, "Activated Vehicle QR" if next_active else "Revoked Vehicle QR", "QR System", vehicle.registration_number, qr_obj.qr_token)
    db.commit()
    return {"is_active": next_active}


REPORT_SPECS: dict[str, tuple[str, Any, Any, Any, set[str], Any, list[Any]]] = {
    "applicants": ("Applicants Registry Report", select(Applicant.applicant_code, Applicant.full_name, Applicant.dob, Applicant.gender, Applicant.phone, Applicant.email, Applicant.address, Applicant.registration_date), Applicant.registration_date, Applicant.gender, {"Male", "Female", "Other"}, Applicant.id.desc(), [Applicant.full_name, Applicant.applicant_code, Applicant.email]),
    "learner_licences": ("Learner Licences Report", select(LearnerLicence.application_no, func.coalesce(LearnerLicence.learner_number, "Pending").label("learner_number"), Applicant.full_name, LearnerLicence.vehicle_class, LearnerLicence.verification_status, LearnerLicence.status, LearnerLicence.applied_date, func.coalesce(LearnerLicence.issue_date, "-").label("issue_date"), func.coalesce(LearnerLicence.expiry_date, "-").label("expiry_date")).join(Applicant, Applicant.id == LearnerLicence.applicant_id), LearnerLicence.applied_date, LearnerLicence.status, {"Pending", "Scheduled", "Approved", "Rejected"}, LearnerLicence.id.desc(), [LearnerLicence.application_no, LearnerLicence.learner_number, Applicant.full_name]),
    "driving_licences": ("Driving Licences Report", select(DrivingLicence.application_no, func.coalesce(DrivingLicence.licence_number, "Pending").label("licence_number"), Applicant.full_name, DrivingLicence.vehicle_class, DrivingLicence.status, DrivingLicence.applied_date, func.coalesce(DrivingLicence.issue_date, "-").label("issue_date"), func.coalesce(DrivingLicence.validity_date, "-").label("validity_date")).join(Applicant, Applicant.id == DrivingLicence.applicant_id), DrivingLicence.applied_date, DrivingLicence.status, {"Pending", "Scheduled", "Approved", "Rejected", "Expired", "Renewed"}, DrivingLicence.id.desc(), [DrivingLicence.application_no, DrivingLicence.licence_number, Applicant.full_name]),
    "vehicles": ("Registered Vehicles Report", select(Vehicle.registration_number, Applicant.full_name.label("owner_name"), Vehicle.vehicle_type, Vehicle.make_model, Vehicle.fuel_type, Vehicle.chassis_number, Vehicle.registration_date, Vehicle.registration_validity, Vehicle.status).join(Applicant, Applicant.id == Vehicle.applicant_id), Vehicle.registration_date, Vehicle.status, {"Active", "Suspended", "Transferred", "Scrapped"}, Vehicle.id.desc(), [Vehicle.registration_number, Vehicle.make_model, Applicant.full_name]),
    "insurance": ("Vehicle Insurance Report", select(InsuranceRecord.policy_number, Vehicle.registration_number, InsuranceRecord.provider_name, InsuranceRecord.coverage_type, InsuranceRecord.premium_amount, InsuranceRecord.start_date, InsuranceRecord.expiry_date, InsuranceRecord.status).join(Vehicle, Vehicle.id == InsuranceRecord.vehicle_id), InsuranceRecord.expiry_date, InsuranceRecord.status, {"Active", "Expiring Soon", "Expired"}, InsuranceRecord.expiry_date.asc(), [InsuranceRecord.policy_number, InsuranceRecord.provider_name, Vehicle.registration_number]),
    "puc": ("PUC Certificates Report", select(PucRecord.certificate_number, Vehicle.registration_number, PucRecord.testing_center, PucRecord.co_level, PucRecord.hc_level, PucRecord.issue_date, PucRecord.expiry_date, PucRecord.emission_status).join(Vehicle, Vehicle.id == PucRecord.vehicle_id), PucRecord.expiry_date, PucRecord.emission_status, {"Valid", "Expiring Soon", "Expired", "Failed"}, PucRecord.expiry_date.asc(), [PucRecord.certificate_number, PucRecord.testing_center, Vehicle.registration_number]),
    "fines": ("Traffic Fines Report", select(TrafficFine.fine_code, Vehicle.registration_number, Applicant.full_name.label("owner_name"), TrafficFine.violation_type, TrafficFine.location, TrafficFine.fine_amount, TrafficFine.issue_date, TrafficFine.payment_status).join(Vehicle, Vehicle.id == TrafficFine.vehicle_id).join(Applicant, Applicant.id == Vehicle.applicant_id), TrafficFine.issue_date, TrafficFine.payment_status, {"Unpaid", "Paid", "Waived"}, TrafficFine.id.desc(), [TrafficFine.fine_code, TrafficFine.violation_type, Vehicle.registration_number]),
    "payments": ("Payments Report", select(Payment.payment_code, TrafficFine.fine_code, Vehicle.registration_number, Payment.amount, Payment.payment_method, Payment.transaction_ref, func.date(Payment.payment_date).label("payment_date"), Payment.payment_status).join(TrafficFine, TrafficFine.id == Payment.fine_id).join(Vehicle, Vehicle.id == TrafficFine.vehicle_id), func.date(Payment.payment_date), Payment.payment_status, {"Completed", "Pending", "Failed", "Refunded"}, Payment.id.desc(), [Payment.payment_code, Payment.transaction_ref, Vehicle.registration_number]),
}


def _build_report_data(db: DbSession, report_type: str, date_from: str, date_to: str, q: str, status_val: str) -> tuple[str, list[dict[str, Any]]]:
    sync_compliance_statuses(db)
    spec = REPORT_SPECS.get(report_type)
    if not spec:
        raise HTTPException(status_code=400, detail="Unknown report type.")
    title, stmt, date_col, st_col, allowed, order_col, search_cols = spec
    if date_from.strip():
        stmt = stmt.where(date_col >= date_from.strip())
    if date_to.strip():
        stmt = stmt.where(date_col <= date_to.strip())
    if status_val.strip() in allowed:
        stmt = stmt.where(st_col == status_val.strip())
    return title, [dict(r) for r in db.execute(apply_search(stmt, search_cols, q).order_by(order_col)).mappings().all()]


@router.get("/reports/{report_type}")
def get_report(report_type: str, _admin: CurrentAdmin, db: DbSession, date_from: str = Query(default="", alias="from"), date_to: str = Query(default="", alias="to"), q: str = Query(default=""), status_val: str = Query(default="", alias="status")):
    title, rows = _build_report_data(db, report_type, date_from, date_to, q, status_val)
    return {"title": title, "rows": rows}


@router.get("/reports/{report_type}/pdf")
def export_report_pdf(report_type: str, _admin: CurrentAdmin, db: DbSession, date_from: str = Query(default="", alias="from"), date_to: str = Query(default="", alias="to"), q: str = Query(default=""), status_val: str = Query(default="", alias="status")):
    title, rows = _build_report_data(db, report_type, date_from, date_to, q, status_val)
    return Response(content=build_report_pdf(title, rows), media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="rto_{report_type}_{iso_today(0)}.pdf"'})


@router.get("/admin/users")
def list_admin_users(_admin: SuperAdmin, db: DbSession, q: str = Query(default="")):
    stmt = select(Admin.id, Admin.username, Admin.full_name, Admin.email, Admin.role, Admin.is_active, Admin.last_login_at, Admin.created_at)
    stmt = apply_search(stmt, [Admin.username, Admin.full_name, Admin.email, Admin.role], q).order_by(Admin.id.asc())
    return {"users": [dict(r) for r in db.execute(stmt).mappings().all()]}


@router.post("/admin/users", status_code=status.HTTP_201_CREATED)
def create_admin_user(body: AdminUserCreate, admin_ctx: SuperAdmin, db: DbSession):
    ensure_unique(db, Admin, (Admin.username == body.username) | (Admin.email == body.email), "Username or email already exists.")
    user = Admin(username=body.username, full_name=body.full_name, email=body.email, password_hash=hash_password(body.password), role=body.role, is_active=1)
    db.add(user)
    db.flush()
    log_activity(db, admin_ctx.id, admin_ctx.username, "Created Admin Account", "Administration", body.username, f"Role: {body.role}")
    db.commit()
    return {"user": {k: getattr(user, k) for k in ("id", "username", "full_name", "email", "role", "is_active", "last_login_at", "created_at")}}


def _apply_admin_user_update(user_id: int, body: AdminUserUpdate, admin_ctx: SuperAdmin, db: DbSession) -> dict[str, Any]:
    target = get_or_404(db, Admin, user_id, "Admin user not found.")
    if user_id == admin_ctx.id and body.is_active is not None and not bool(body.is_active):
        raise HTTPException(status_code=400, detail="You cannot disable your own active administrator account.")

    if target.role == "super_admin" and target.is_active == 1:
        demoting = body.role is not None and body.role != "super_admin"
        disabling = body.is_active is not None and not bool(body.is_active)
        if demoting or disabling:
            active_supers = db.scalar(select(func.count(Admin.id)).where(Admin.role == "super_admin", Admin.is_active == 1)) or 0
            if active_supers <= 1:
                raise HTTPException(status_code=400, detail="Cannot demote or disable the last active Super Admin account.")

    changed: list[str] = []
    if body.username is not None and body.username != target.username:
        ensure_unique(db, Admin, (Admin.username == body.username) & (Admin.id != user_id), "Username already exists.")
        target.username = body.username
        changed.append("username")
    if body.email is not None and body.email != target.email:
        ensure_unique(db, Admin, (Admin.email == body.email) & (Admin.id != user_id), "Email already exists.")
        target.email = body.email
        changed.append("email")
    if body.full_name is not None and body.full_name != target.full_name:
        target.full_name = body.full_name
        changed.append("full_name")
    if body.role is not None and body.role != target.role:
        target.role = body.role
        changed.append(f"role={body.role}")
    if body.is_active is not None:
        next_active = int(bool(body.is_active))
        if next_active != target.is_active:
            target.is_active = next_active
            changed.append(f"is_active={next_active}")
            if next_active == 0:
                db.execute(update(AdminSession).where(AdminSession.admin_id == user_id).values(revoked=1))

    detail = f"Updated {', '.join(changed)}" if changed else "Account verified (no changes)"
    log_activity(db, admin_ctx.id, admin_ctx.username, "Updated Admin Account", "Administration", target.username, detail)
    db.commit()
    return {"user": {k: getattr(target, k) for k in ("id", "username", "full_name", "email", "role", "is_active", "last_login_at", "created_at")}}


@router.patch("/admin/users/{user_id}")
def patch_admin_user(user_id: int, body: AdminUserUpdate, admin_ctx: SuperAdmin, db: DbSession):
    return _apply_admin_user_update(user_id, body, admin_ctx, db)


@router.put("/admin/users/{user_id}")
def put_admin_user(user_id: int, body: AdminUserUpdate, admin_ctx: SuperAdmin, db: DbSession):
    return _apply_admin_user_update(user_id, body, admin_ctx, db)


@router.delete("/admin/users/{user_id}")
def delete_admin_user(user_id: int, admin_ctx: SuperAdmin, db: DbSession):
    target = get_or_404(db, Admin, user_id, "Admin user not found.")
    if user_id == admin_ctx.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own active administrator account.")
    if target.role == "super_admin" and target.is_active == 1:
        active_supers = db.scalar(select(func.count(Admin.id)).where(Admin.role == "super_admin", Admin.is_active == 1)) or 0
        if active_supers <= 1:
            raise HTTPException(status_code=400, detail="Cannot delete the last active Super Admin account.")

    deleted_username, deleted_role, deleted_email = target.username, target.role, target.email
    db.execute(update(AdminSession).where(AdminSession.admin_id == user_id).values(revoked=1))
    db.execute(delete(AdminSession).where(AdminSession.admin_id == user_id))
    db.delete(target)
    log_activity(db, admin_ctx.id, admin_ctx.username, "Deleted Admin Account", "Administration", deleted_username, f"Deleted {deleted_role} account ({deleted_email})")
    db.commit()
    return {"ok": True, "message": f"User account '{deleted_username}' deleted."}


@router.get("/admin/activity-logs")
def list_activity_logs(_admin: OfficerAdmin, db: DbSession):
    return {"logs": [to_dict(l) for l in db.scalars(select(ActivityLog).order_by(ActivityLog.id.desc()).limit(100)).all()]}


CORE_MODELS = [
    ("admins", Admin), ("applicants", Applicant), ("learner_licences", LearnerLicence), ("driving_licences", DrivingLicence),
    ("licence_examinations", LicenceExamination), ("vehicles", Vehicle), ("ownership_history", OwnershipHistory),
    ("insurance_records", InsuranceRecord), ("puc_records", PucRecord), ("traffic_fines", TrafficFine),
    ("payments", Payment), ("qr_references", QrReference), ("notifications", Notification), ("activity_logs", ActivityLog),
]
BACKUP_TABLES = ["applicants", "learner_licences", "driving_licences", "licence_examinations", "vehicles", "ownership_history", "insurance_records", "puc_records", "traffic_fines", "payments", "qr_references", "notifications"]


@router.get("/admin/database/stats")
def database_stats(_admin: SuperAdmin, db: DbSession):
    return {"dbSizeBytes": settings.db_path.stat().st_size if settings.db_path.exists() else 0, "tables": [{"table": name, "count": db.scalar(select(func.count(model.id))) or 0} for name, model in CORE_MODELS]}


@router.get("/admin/database/backup-json")
def backup_json(admin_ctx: SuperAdmin, db: DbSession):
    model_map = dict(CORE_MODELS)
    tables_payload = {name: [to_dict(r) for r in db.scalars(select(model_map[name]).order_by(model_map[name].id.asc())).all()] for name in [*BACKUP_TABLES, "activity_logs"]}
    log_activity(db, admin_ctx.id, admin_ctx.username, "Exported JSON Backup", "Database", "rto_ms_backup.json", "Full database snapshot exported")
    db.commit()
    return JSONResponse(content={"meta": {"system": "RTO-MS", "exported_at": datetime.now(timezone.utc).isoformat(), "exported_by": admin_ctx.username, "version": 1}, "tables": tables_payload}, headers={"Content-Disposition": f'attachment; filename="rto_ms_backup_{iso_today(0)}.json"'})


def _safe_unlink(path: str) -> None:
    try:
        p = Path(path)
        if p.exists():
            p.unlink()
    except OSError:
        pass


@router.get("/admin/database/backup-sqlite")
def backup_sqlite(background_tasks: BackgroundTasks, admin_ctx: SuperAdmin, db: DbSession):
    backup_dir = settings.backup_dir.resolve()
    filename = f"rto_ms_snapshot_{int(time.time() * 1000)}.db"
    target = (backup_dir / filename).resolve()
    if backup_dir not in target.parents:
        raise HTTPException(status_code=400, detail="Invalid backup destination path.")
    with engine.connect() as conn:
        conn.exec_driver_sql("VACUUM INTO ?", (str(target),))
    log_activity(db, admin_ctx.id, admin_ctx.username, "Exported SQLite Snapshot", "Database", filename, "Binary SQLite backup generated")
    db.commit()
    background_tasks.add_task(_safe_unlink, str(target))
    return FileResponse(path=target, filename=f"rto_ms_{iso_today(0)}.db", media_type="application/octet-stream")


@router.post("/admin/database/restore-json")
def restore_json(payload: dict[str, Any], admin_ctx: SuperAdmin, db: DbSession):
    meta, tables = payload.get("meta"), payload.get("tables")
    if not isinstance(meta, dict) or meta.get("system") != "RTO-MS" or not isinstance(tables, dict):
        raise HTTPException(status_code=400, detail="Invalid backup JSON structure.")
    for name in BACKUP_TABLES:
        if not isinstance(tables.get(name), list):
            raise HTTPException(status_code=400, detail=f"Missing or invalid table array in backup: {name}")

    delete_order = ["payments", "traffic_fines", "puc_records", "insurance_records", "ownership_history", "qr_references", "licence_examinations", "driving_licences", "learner_licences", "vehicles", "applicants", "notifications"]
    raw_conn = engine.raw_connection()
    try:
        cur = raw_conn.cursor()
        cur.execute("PRAGMA foreign_keys = OFF;")
        cur.execute("BEGIN TRANSACTION;")
        for name in delete_order:
            cur.execute(f"DELETE FROM {name}")
        for name in BACKUP_TABLES:
            rows = tables[name]
            if not rows:
                continue
            if not all(isinstance(r, dict) for r in rows):
                raise ValueError("Invalid backup row format")
            valid_cols = {c[1] for c in cur.execute(f"PRAGMA table_info({name})").fetchall()}
            cols = [k for k in rows[0].keys() if k in valid_cols]
            if cols:
                cur.executemany(f"INSERT INTO {name} ({', '.join(cols)}) VALUES ({', '.join('?' for _ in cols)})", [tuple(row.get(c) for c in cols) for row in rows])
        if cur.execute("PRAGMA foreign_key_check;").fetchall():
            raise ValueError("Foreign key check failed")
        raw_conn.commit()
    except Exception:
        raw_conn.rollback()
        raise HTTPException(status_code=400, detail="Database restore failed due to data integrity mismatch.")
    finally:
        try:
            raw_conn.execute("PRAGMA foreign_keys = ON;")
        finally:
            raw_conn.close()

    db.expire_all()
    log_activity(db, admin_ctx.id, admin_ctx.username, "Restored Database Backup", "Database", "JSON Snapshot", "Restored all domain tables cleanly")
    db.commit()
    return {"ok": True, "message": "Database restored successfully from JSON backup."}
