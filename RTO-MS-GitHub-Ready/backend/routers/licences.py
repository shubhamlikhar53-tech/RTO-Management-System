from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from backend.database import iso_today
from backend.models import Applicant, DrivingLicence, LearnerLicence, LicenceExamination
from backend.schemas import DecisionIn, DrivingLicenceIn, ExamCreateIn, ExamResultIn, LearnerLicenceIn, LearnerVerifyIn
from backend.security import ComplianceWriter, DbSession, InspectorAdmin, OfficerAdmin, StaffAdmin, get_current_admin
from backend.services import apply_search, flatten_rows, get_or_404, log_activity, next_sequence_code, to_dict

router = APIRouter(prefix="/api/licences", tags=["licences"], dependencies=[Depends(get_current_admin)])


@router.get("/learner")
def list_learner_licences(db: DbSession, q: str = Query(default=""), status_filter: str = Query(default="", alias="status")):
    stmt = select(LearnerLicence, Applicant.full_name, Applicant.applicant_code, Applicant.dob, Applicant.phone, Applicant.email, Applicant.address).join(Applicant, Applicant.id == LearnerLicence.applicant_id)
    stmt = apply_search(stmt, [LearnerLicence.application_no, LearnerLicence.learner_number, Applicant.full_name, Applicant.applicant_code], q)
    if status_filter.strip() in {"Pending", "Scheduled", "Approved", "Rejected"}:
        stmt = stmt.where(LearnerLicence.status == status_filter.strip())
    return {"learnerLicences": flatten_rows(db.execute(stmt.order_by(LearnerLicence.id.desc())).all())}


@router.post("/learner", status_code=status.HTTP_201_CREATED)
def create_learner_licence(body: LearnerLicenceIn, admin: StaffAdmin, db: DbSession):
    applicant = get_or_404(db, Applicant, body.applicant_id, "Selected applicant does not exist.")
    app_no = next_sequence_code(db, LearnerLicence, LearnerLicence.application_no, f"LL-APP-{datetime.now(timezone.utc).year}")
    docs = [int(bool(getattr(body, f))) for f in ("doc_id_proof", "doc_address_proof", "doc_age_proof", "doc_medical_cert")]
    ll = LearnerLicence(
        application_no=app_no, applicant_id=applicant.id, vehicle_class=body.vehicle_class.strip(), blood_group=body.blood_group.strip(),
        doc_id_proof=docs[0], doc_address_proof=docs[1], doc_age_proof=docs[2], doc_medical_cert=docs[3],
        verification_status="Verified" if all(docs[:3]) else "Pending", status="Pending", remarks=(body.remarks or "").strip() or None,
    )
    db.add(ll)
    db.flush()
    log_activity(db, admin.id, admin.username, "Created Learner Application", "Learner Licence", app_no, applicant.full_name)
    db.commit()
    db.refresh(ll)
    return {"learnerLicence": to_dict(ll)}


@router.patch("/learner/{ll_id}/verify")
def verify_learner_docs(ll_id: int, body: LearnerVerifyIn, admin: StaffAdmin, db: DbSession):
    ll = get_or_404(db, LearnerLicence, ll_id, "Learner licence application not found.")
    for field in ("doc_id_proof", "doc_address_proof", "doc_age_proof", "doc_medical_cert"):
        setattr(ll, field, int(bool(getattr(body, field))))
    ll.verification_status, ll.remarks, ll.reviewed_by = body.verification_status, (body.remarks or "").strip() or None, admin.id
    log_activity(db, admin.id, admin.username, "Verified Documents", "Learner Licence", ll.application_no, body.verification_status)
    db.commit()
    db.refresh(ll)
    return {"learnerLicence": to_dict(ll)}


@router.patch("/learner/{ll_id}/decision")
def decide_learner_licence(ll_id: int, body: DecisionIn, admin: OfficerAdmin, db: DbSession):
    ll = get_or_404(db, LearnerLicence, ll_id, "Learner licence application not found.")
    remarks = (body.remarks or "").strip() or None
    if body.decision == "Approved":
        if ll.verification_status != "Verified":
            raise HTTPException(status_code=400, detail="Documents must be marked Verified before approving the learner licence.")
        ll.learner_number = ll.learner_number or next_sequence_code(db, LearnerLicence, LearnerLicence.learner_number, f"LL-{datetime.now(timezone.utc).year}")
        ll.status, ll.issue_date, ll.expiry_date, ll.remarks, ll.reviewed_by = "Approved", iso_today(0), iso_today(180), remarks, admin.id
        log_activity(db, admin.id, admin.username, "Approved Learner Licence", "Learner Licence", ll.learner_number, "Learner licence issued")
    else:
        ll.status, ll.remarks, ll.reviewed_by = "Rejected", remarks or "Application rejected during review", admin.id
        log_activity(db, admin.id, admin.username, "Rejected Learner Licence", "Learner Licence", ll.application_no, remarks)
    db.commit()
    db.refresh(ll)
    return {"learnerLicence": to_dict(ll)}


@router.get("/driving")
def list_driving_licences(db: DbSession, q: str = Query(default=""), status_filter: str = Query(default="", alias="status")):
    stmt = (
        select(DrivingLicence, Applicant.full_name, Applicant.applicant_code, Applicant.dob, Applicant.phone, Applicant.email, Applicant.address, LearnerLicence.learner_number, LearnerLicence.application_no.label("ll_application_no"))
        .join(Applicant, Applicant.id == DrivingLicence.applicant_id)
        .join(LearnerLicence, LearnerLicence.id == DrivingLicence.learner_licence_id)
    )
    stmt = apply_search(stmt, [DrivingLicence.application_no, DrivingLicence.licence_number, Applicant.full_name, LearnerLicence.learner_number], q)
    if status_filter.strip() in {"Pending", "Scheduled", "Approved", "Rejected", "Expired", "Renewed"}:
        stmt = stmt.where(DrivingLicence.status == status_filter.strip())
    return {"drivingLicences": flatten_rows(db.execute(stmt.order_by(DrivingLicence.id.desc())).all())}


@router.post("/driving", status_code=status.HTTP_201_CREATED)
def create_driving_licence(body: DrivingLicenceIn, admin: StaffAdmin, db: DbSession):
    ll = get_or_404(db, LearnerLicence, body.learner_licence_id, "Referenced learner licence not found.")
    if ll.status != "Approved":
        raise HTTPException(status_code=400, detail="Only an Approved learner licence can be referenced for a permanent driving licence.")
    app_no = next_sequence_code(db, DrivingLicence, DrivingLicence.application_no, f"DL-APP-{datetime.now(timezone.utc).year}")
    dl = DrivingLicence(application_no=app_no, applicant_id=ll.applicant_id, learner_licence_id=ll.id, vehicle_class=body.vehicle_class.strip() or ll.vehicle_class, status="Pending", remarks=(body.remarks or "").strip() or None)
    db.add(dl)
    db.flush()
    log_activity(db, admin.id, admin.username, "Submitted DL Application", "Driving Licence", app_no, f"Linked to {ll.learner_number}")
    db.commit()
    db.refresh(dl)
    return {"drivingLicence": to_dict(dl)}


@router.patch("/driving/{dl_id}/decision")
def decide_driving_licence(dl_id: int, body: DecisionIn, admin: OfficerAdmin, db: DbSession):
    dl = get_or_404(db, DrivingLicence, dl_id, "Driving licence application not found.")
    remarks = (body.remarks or "").strip() or None
    if body.decision == "Approved":
        dl.licence_number = dl.licence_number or next_sequence_code(db, DrivingLicence, DrivingLicence.licence_number, f"DL-KA01-{datetime.now(timezone.utc).year}")
        dl.status, dl.issue_date, dl.validity_date, dl.remarks, dl.approved_by = "Approved", iso_today(0), iso_today(3650), remarks, admin.id
        log_activity(db, admin.id, admin.username, "Issued Driving Licence", "Driving Licence", dl.licence_number, "Driving licence approved")
    else:
        dl.status, dl.remarks, dl.approved_by = "Rejected", remarks or "Failed driving evaluation", admin.id
        log_activity(db, admin.id, admin.username, "Rejected DL Application", "Driving Licence", dl.application_no, remarks)
    db.commit()
    db.refresh(dl)
    return {"drivingLicence": to_dict(dl)}


@router.post("/driving/{dl_id}/renew")
def renew_driving_licence(dl_id: int, admin: OfficerAdmin, db: DbSession):
    dl = db.get(DrivingLicence, dl_id)
    if not dl or not dl.licence_number:
        raise HTTPException(status_code=404, detail="Issued driving licence not found.")
    today = iso_today(0)
    base_dt = datetime.fromisoformat(dl.validity_date) if dl.validity_date and dl.validity_date > today else datetime.now(timezone.utc)
    next_val = (base_dt + timedelta(days=5 * 365)).date().isoformat()
    dl.status, dl.validity_date, dl.last_renewed_date, dl.approved_by = "Renewed", next_val, today, admin.id
    dl.renewal_count += 1
    log_activity(db, admin.id, admin.username, "Renewed Driving Licence", "Driving Licence", dl.licence_number, f"Extended to {next_val}")
    db.commit()
    db.refresh(dl)
    return {"drivingLicence": to_dict(dl)}


@router.get("/exams")
def list_examinations(db: DbSession, exam_type: str = Query(default="", alias="type"), result_filter: str = Query(default="", alias="result")):
    stmt = (
        select(LicenceExamination, Applicant.full_name, Applicant.applicant_code, LearnerLicence.application_no.label("ll_app_no"), DrivingLicence.application_no.label("dl_app_no"))
        .join(Applicant, Applicant.id == LicenceExamination.applicant_id)
        .outerjoin(LearnerLicence, LearnerLicence.id == LicenceExamination.learner_licence_id)
        .outerjoin(DrivingLicence, DrivingLicence.id == LicenceExamination.driving_licence_id)
    )
    if exam_type.strip() in {"Learner", "Permanent"}:
        stmt = stmt.where(LicenceExamination.licence_type == exam_type.strip())
    if result_filter.strip() in {"Scheduled", "Passed", "Failed", "Absent"}:
        stmt = stmt.where(LicenceExamination.result == result_filter.strip())
    return {"examinations": flatten_rows(db.execute(stmt.order_by(LicenceExamination.scheduled_date.desc(), LicenceExamination.id.desc())).all())}


@router.post("/exams", status_code=status.HTTP_201_CREATED)
def schedule_examination(body: ExamCreateIn, admin: ComplianceWriter, db: DbSession):
    ll_id = dl_id = None
    if body.licence_type == "Learner":
        ll = get_or_404(db, LearnerLicence, body.target_id, "Learner licence application not found.")
        applicant_id, ll_id = ll.applicant_id, ll.id
        if ll.status == "Pending":
            ll.status = "Scheduled"
    else:
        dl = get_or_404(db, DrivingLicence, body.target_id, "Driving licence application not found.")
        applicant_id, dl_id = dl.applicant_id, dl.id
        if dl.status == "Pending":
            dl.status = "Scheduled"

    exam_code = next_sequence_code(db, LicenceExamination, LicenceExamination.exam_code, f"EXM-{datetime.now(timezone.utc).year}")
    exam = LicenceExamination(
        exam_code=exam_code, licence_type=body.licence_type, learner_licence_id=ll_id, driving_licence_id=dl_id,
        applicant_id=applicant_id, scheduled_date=body.scheduled_date.strip(), scheduled_slot=body.scheduled_slot.strip(),
        test_center=body.test_center.strip(), examiner_name=body.examiner_name.strip(), result="Scheduled",
    )
    db.add(exam)
    db.flush()
    log_activity(db, admin.id, admin.username, "Scheduled Examination", "Examinations", exam_code, f"{body.licence_type} test on {body.scheduled_date}")
    db.commit()
    db.refresh(exam)
    return {"examination": to_dict(exam)}


@router.patch("/exams/{exam_id}/result")
def record_exam_result(exam_id: int, body: ExamResultIn, admin: InspectorAdmin, db: DbSession):
    exam = get_or_404(db, LicenceExamination, exam_id, "Examination record not found.")
    exam.score, exam.result, exam.notes = body.score, body.result, (body.notes or "").strip() or None
    detail = f"{body.result}{f' ({body.score}/100)' if body.score is not None else ''}"
    log_activity(db, admin.id, admin.username, "Recorded Exam Result", "Examinations", exam.exam_code, detail)
    db.commit()
    db.refresh(exam)
    return {"examination": to_dict(exam)}
