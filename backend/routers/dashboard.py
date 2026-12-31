from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, literal, select, text, update
from backend.database import sync_compliance_statuses
from backend.models import ActivityLog, Applicant, DrivingLicence, InsuranceRecord, LearnerLicence, Notification, PucRecord, TrafficFine, Vehicle
from backend.security import DbSession, get_current_admin
from backend.services import to_dict

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"], dependencies=[Depends(get_current_admin)])


@router.get("/stats")
def dashboard_stats(db: DbSession):
    sync_compliance_statuses(db)
    total_dl = db.scalar(select(func.count(DrivingLicence.id)).where(DrivingLicence.status.in_(["Approved", "Renewed"]))) or 0
    total_ll = db.scalar(select(func.count(LearnerLicence.id)).where(LearnerLicence.status == "Approved")) or 0
    ll_pending = db.scalar(select(func.count(LearnerLicence.id)).where(LearnerLicence.status.in_(["Pending", "Scheduled"]))) or 0
    dl_pending = db.scalar(select(func.count(DrivingLicence.id)).where(DrivingLicence.status.in_(["Pending", "Scheduled"]))) or 0
    ll_rej = db.scalar(select(func.count(LearnerLicence.id)).where(LearnerLicence.status == "Rejected")) or 0
    dl_rej = db.scalar(select(func.count(DrivingLicence.id)).where(DrivingLicence.status == "Rejected")) or 0

    fine_row = db.execute(text("""
        SELECT COUNT(*) AS totalCount, COALESCE(SUM(fine_amount), 0) AS totalAmount,
               COALESCE(SUM(CASE WHEN payment_status = 'Paid' THEN 1 ELSE 0 END), 0) AS paidCount,
               COALESCE(SUM(CASE WHEN payment_status = 'Paid' THEN fine_amount ELSE 0 END), 0) AS paidAmount,
               COALESCE(SUM(CASE WHEN payment_status = 'Unpaid' THEN 1 ELSE 0 END), 0) AS unpaidCount,
               COALESCE(SUM(CASE WHEN payment_status = 'Unpaid' THEN fine_amount ELSE 0 END), 0) AS unpaidAmount
        FROM traffic_fines
    """)).mappings().one()

    monthly = db.execute(text("""
        WITH months(ym) AS (
            SELECT strftime('%Y-%m', date('now', '-5 months')) UNION ALL SELECT strftime('%Y-%m', date('now', '-4 months'))
            UNION ALL SELECT strftime('%Y-%m', date('now', '-3 months')) UNION ALL SELECT strftime('%Y-%m', date('now', '-2 months'))
            UNION ALL SELECT strftime('%Y-%m', date('now', '-1 months')) UNION ALL SELECT strftime('%Y-%m', date('now'))
        )
        SELECT m.ym AS month,
               (SELECT COUNT(*) FROM applicants a WHERE strftime('%Y-%m', a.registration_date) = m.ym) AS applicants,
               (SELECT COUNT(*) FROM vehicles v WHERE strftime('%Y-%m', v.registration_date) = m.ym) AS vehicles,
               (SELECT COUNT(*) FROM learner_licences l WHERE strftime('%Y-%m', l.applied_date) = m.ym) +
               (SELECT COUNT(*) FROM driving_licences d WHERE strftime('%Y-%m', d.applied_date) = m.ym) AS licences
        FROM months m ORDER BY m.ym ASC
    """)).mappings().all()

    fuels = db.execute(select(Vehicle.fuel_type.label("label"), func.count(Vehicle.id).label("value")).group_by(Vehicle.fuel_type).order_by(func.count(Vehicle.id).desc())).mappings().all()

    return {
        "kpis": {
            "totalApplicants": db.scalar(select(func.count(Applicant.id))) or 0,
            "totalVehicles": db.scalar(select(func.count(Vehicle.id))) or 0,
            "totalDrivingLicences": total_dl,
            "totalLearnerLicences": total_ll,
            "pendingApplications": ll_pending + dl_pending,
            "approvedApplications": total_ll + total_dl,
            "rejectedApplications": ll_rej + dl_rej,
            "totalTrafficFines": fine_row["totalCount"],
            "totalFineAmount": float(fine_row["totalAmount"]),
            "paidFines": fine_row["paidCount"],
            "paidFineAmount": float(fine_row["paidAmount"]),
            "unpaidFines": fine_row["unpaidCount"],
            "unpaidFineAmount": float(fine_row["unpaidAmount"]),
            "expiringInsurance": db.scalar(select(func.count(InsuranceRecord.id)).where(InsuranceRecord.status.in_(["Expiring Soon", "Expired"]))) or 0,
            "expiringPuc": db.scalar(select(func.count(PucRecord.id)).where(PucRecord.emission_status.in_(["Expiring Soon", "Expired", "Failed"]))) or 0,
            "unreadNotifications": db.scalar(select(func.count(Notification.id)).where(Notification.is_read == 0)) or 0,
        },
        "monthlyOverview": [dict(r) for r in monthly],
        "vehicleFuelBreakdown": [dict(r) for r in fuels],
        "recentActivities": [to_dict(a) for a in db.scalars(select(ActivityLog).order_by(ActivityLog.id.desc()).limit(10)).all()],
    }


@router.get("/notifications")
def list_notifications(db: DbSession):
    return {"notifications": [to_dict(n) for n in db.scalars(select(Notification).order_by(Notification.is_read.asc(), Notification.id.desc()).limit(30)).all()]}


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, db: DbSession):
    db.execute(update(Notification).where(Notification.id == notification_id).values(is_read=1))
    db.commit()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(db: DbSession):
    db.execute(update(Notification).values(is_read=1))
    db.commit()
    return {"ok": True}


@router.get("/search")
def global_search(db: DbSession, q: str = Query(default="")):
    term = q.strip()
    if len(term) < 2:
        return {"results": []}
    like = f"%{term}%"
    queries = [
        select(Applicant.id, Applicant.applicant_code.label("code"), Applicant.full_name.label("title"), Applicant.email.label("subtitle"), literal("applicants").label("module")).where(Applicant.full_name.like(like) | Applicant.applicant_code.like(like) | Applicant.phone.like(like)).limit(5),
        select(Vehicle.id, Vehicle.registration_number.label("code"), Vehicle.make_model.label("title"), (Vehicle.fuel_type + " · " + Vehicle.vehicle_type).label("subtitle"), literal("vehicles").label("module")).where(Vehicle.registration_number.like(like) | Vehicle.make_model.like(like) | Vehicle.chassis_number.like(like)).limit(5),
        select(DrivingLicence.id, func.coalesce(DrivingLicence.licence_number, DrivingLicence.application_no).label("code"), DrivingLicence.vehicle_class.label("title"), DrivingLicence.status.label("subtitle"), literal("driving-licences").label("module")).where(DrivingLicence.application_no.like(like) | DrivingLicence.licence_number.like(like)).limit(5),
        select(TrafficFine.id, TrafficFine.fine_code.label("code"), TrafficFine.violation_type.label("title"), (TrafficFine.payment_status + " · ₹" + func.cast(TrafficFine.fine_amount, TrafficFine.fine_code.type)).label("subtitle"), literal("fines").label("module")).where(TrafficFine.fine_code.like(like) | TrafficFine.violation_type.like(like)).limit(5),
    ]
    return {"results": [dict(r) for stmt in queries for r in db.execute(stmt).mappings().all()]}
