from datetime import datetime, timezone
import secrets
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from backend.database import iso_today
from backend.models import Applicant, Notification, Payment, TrafficFine, Vehicle
from backend.schemas import FineCreateIn, FineUpdateIn, PaymentIn
from backend.security import DbSession, InspectorAdmin, OfficerAdmin, StaffAdmin, get_current_admin
from backend.services import apply_search, delete_with_audit, flatten_rows, get_or_404, log_activity, next_sequence_code, to_dict

router = APIRouter(prefix="/api/enforcement", tags=["enforcement"], dependencies=[Depends(get_current_admin)])

PAYMENT_METHOD_MAP = {
    "UPI": "UPI Simulation", "UPI Simulation": "UPI Simulation",
    "Card": "Card Simulation", "Card Simulation": "Card Simulation",
    "NetBanking": "NetBanking Simulation", "NetBanking Simulation": "NetBanking Simulation",
    "Cash Counter": "Cash Counter",
}


@router.get("/fines")
def list_fines(db: DbSession, q: str = Query(default=""), status_filter: str = Query(default="", alias="status")):
    stmt = select(TrafficFine, Vehicle.registration_number, Vehicle.make_model, Vehicle.vehicle_type, Applicant.full_name.label("owner_name"), Applicant.phone.label("owner_phone")).join(Vehicle, Vehicle.id == TrafficFine.vehicle_id).join(Applicant, Applicant.id == Vehicle.applicant_id)
    stmt = apply_search(stmt, [TrafficFine.fine_code, TrafficFine.violation_type, Vehicle.registration_number, Applicant.full_name], q)
    if status_filter.strip() in {"Unpaid", "Paid", "Waived"}:
        stmt = stmt.where(TrafficFine.payment_status == status_filter.strip())
    return {"fines": flatten_rows(db.execute(stmt.order_by(TrafficFine.id.desc())).all())}


@router.post("/fines", status_code=status.HTTP_201_CREATED)
def create_fine(body: FineCreateIn, admin: InspectorAdmin, db: DbSession):
    vehicle = get_or_404(db, Vehicle, body.vehicle_id, "Selected vehicle not found.")
    fine_code = next_sequence_code(db, TrafficFine, TrafficFine.fine_code, f"CHLN-{datetime.now(timezone.utc).year}")
    fine = TrafficFine(
        fine_code=fine_code, vehicle_id=vehicle.id, violation_type=body.violation_type.strip(),
        violation_description=body.violation_description.strip(), location=body.location.strip(),
        fine_amount=body.fine_amount, issue_date=(body.issue_date or "").strip() or iso_today(0),
        due_date=(body.due_date or "").strip() or iso_today(15), payment_status="Unpaid", issued_by=admin.id,
    )
    db.add(fine)
    db.flush()
    db.add(Notification(category="Fine Alert", title=f"New Violation {fine_code}: {vehicle.registration_number}", message=f"{fine.violation_type} — ₹{body.fine_amount:,.0f} pending settlement.", severity="warning", related_entity_type="traffic_fines", related_entity_id=fine.id))
    log_activity(db, admin.id, admin.username, "Issued Traffic Fine", "Traffic Fines", fine_code, f"{vehicle.registration_number} ({fine.violation_type})")
    db.commit()
    db.refresh(fine)
    return {"fine": to_dict(fine)}


@router.put("/fines/{fine_id}")
def update_fine(fine_id: int, body: FineUpdateIn, admin: InspectorAdmin, db: DbSession):
    fine = get_or_404(db, TrafficFine, fine_id, "Traffic fine not found.")
    if fine.payment_status != "Unpaid":
        raise HTTPException(status_code=409, detail=f"Cannot edit fine {fine.fine_code} because it is already {fine.payment_status}.")
    fine.violation_type, fine.violation_description, fine.location, fine.fine_amount = body.violation_type.strip(), body.violation_description.strip(), body.location.strip(), body.fine_amount
    fine.due_date = (body.due_date or fine.due_date).strip()
    log_activity(db, admin.id, admin.username, "Updated Traffic Fine", "Traffic Fines", fine.fine_code, f"{fine.violation_type} (₹{body.fine_amount})")
    db.commit()
    db.refresh(fine)
    return {"fine": to_dict(fine)}


@router.patch("/fines/{fine_id}/waive")
def waive_fine(fine_id: int, admin: OfficerAdmin, db: DbSession):
    fine = get_or_404(db, TrafficFine, fine_id, "Traffic fine not found.")
    if fine.payment_status == "Paid":
        raise HTTPException(status_code=400, detail="Cannot waive a fine that is already paid.")
    fine.payment_status = "Waived"
    log_activity(db, admin.id, admin.username, "Waived Traffic Fine", "Traffic Fines", fine.fine_code, "Status changed to Waived")
    db.commit()
    db.refresh(fine)
    return {"fine": to_dict(fine)}


@router.delete("/fines/{fine_id}")
def delete_fine(fine_id: int, admin: OfficerAdmin, db: DbSession):
    get_or_404(db, TrafficFine, fine_id, "Traffic fine not found.")
    if db.scalar(select(func.count(Payment.id)).where(Payment.fine_id == fine_id)):
        raise HTTPException(status_code=409, detail="Cannot delete a fine that has linked payment records.")
    return delete_with_audit(db, admin, TrafficFine, fine_id, "Traffic fine not found.", "Deleted Traffic Fine", "Traffic Fines", "fine_code")


@router.get("/payments")
def list_payments(db: DbSession, q: str = Query(default=""), method: str = Query(default="")):
    stmt = select(Payment, TrafficFine.fine_code, TrafficFine.violation_type, TrafficFine.location, TrafficFine.issue_date.label("fine_issue_date"), Vehicle.registration_number, Vehicle.make_model, Applicant.full_name.label("owner_name")).join(TrafficFine, TrafficFine.id == Payment.fine_id).join(Vehicle, Vehicle.id == TrafficFine.vehicle_id).join(Applicant, Applicant.id == Vehicle.applicant_id)
    stmt = apply_search(stmt, [Payment.payment_code, Payment.transaction_ref, TrafficFine.fine_code, Vehicle.registration_number, Applicant.full_name], q)
    mapped_method = PAYMENT_METHOD_MAP.get(method.strip())
    if method.strip() and mapped_method:
        stmt = stmt.where(Payment.payment_method == mapped_method)
    return {"payments": flatten_rows(db.execute(stmt.order_by(Payment.id.desc())).all())}


@router.post("/payments", status_code=status.HTTP_201_CREATED)
def record_payment(body: PaymentIn, admin: StaffAdmin, db: DbSession):
    payment_method = PAYMENT_METHOD_MAP.get(body.payment_method.strip())
    if not payment_method:
        raise HTTPException(status_code=400, detail="Invalid payment method.")
    fine = get_or_404(db, TrafficFine, body.fine_id, "Traffic fine not found.")
    if fine.payment_status != "Unpaid":
        raise HTTPException(status_code=409, detail=f"Fine {fine.fine_code} is already marked as {fine.payment_status}.")
    pay_code = next_sequence_code(db, Payment, Payment.payment_code, f"PAY-{datetime.now(timezone.utc).year}")
    payment = Payment(payment_code=pay_code, fine_id=fine.id, amount=fine.fine_amount, payment_method=payment_method, transaction_ref=f"TXN-{secrets.token_hex(4).upper()}", payment_status="Completed", recorded_by=admin.id)
    fine.payment_status = "Paid"
    db.add(payment)
    db.flush()
    log_activity(db, admin.id, admin.username, "Recorded Payment", "Payments", pay_code, f"Settled {fine.fine_code} (₹{fine.fine_amount})")
    db.commit()
    db.refresh(payment)
    return {"payment": to_dict(payment)}
