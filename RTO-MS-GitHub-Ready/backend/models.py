from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, Numeric, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column
from backend.database import Base

NOW_TS = text("(datetime('now'))")
TODAY_DT = text("(date('now'))")


def pk_col():
    return mapped_column(Integer, primary_key=True, autoincrement=True)


def check_col(col_type, expr: str, default: str | None = None):
    return mapped_column(col_type, CheckConstraint(expr), nullable=False, server_default=default)


class Admin(Base):
    __tablename__ = "admins"
    id: Mapped[int] = pk_col()
    username: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String, nullable=False)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    role: Mapped[str] = check_col(String, "role IN ('super_admin', 'rto_officer', 'inspector', 'clerk')")
    is_active: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    last_login_at: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class AdminSession(Base):
    __tablename__ = "admin_sessions"
    id: Mapped[int] = pk_col()
    session_id: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    admin_id: Mapped[int] = mapped_column(ForeignKey("admins.id", ondelete="CASCADE"), nullable=False)
    expires_at: Mapped[str] = mapped_column(Text, nullable=False)
    revoked: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class Applicant(Base):
    __tablename__ = "applicants"
    __table_args__ = (
        Index("idx_applicants_name", "full_name"),
        Index("idx_applicants_code", "applicant_code"),
        Index("idx_applicants_phone", "phone"),
        Index("idx_applicants_email", "email"),
    )
    id: Mapped[int] = pk_col()
    applicant_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String, nullable=False)
    dob: Mapped[str] = mapped_column(String, nullable=False)
    gender: Mapped[str] = check_col(String, "gender IN ('Male', 'Female', 'Other')")
    phone: Mapped[str] = mapped_column(String, nullable=False)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    registration_date: Mapped[str] = mapped_column(Text, nullable=False, server_default=TODAY_DT)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)
    updated_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class LearnerLicence(Base):
    __tablename__ = "learner_licences"
    id: Mapped[int] = pk_col()
    application_no: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    learner_number: Mapped[str | None] = mapped_column(String, unique=True, nullable=True)
    applicant_id: Mapped[int] = mapped_column(ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False)
    vehicle_class: Mapped[str] = mapped_column(String, nullable=False)
    blood_group: Mapped[str] = mapped_column(String, nullable=False)
    doc_id_proof: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    doc_address_proof: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    doc_age_proof: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    doc_medical_cert: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    verification_status: Mapped[str] = check_col(String, "verification_status IN ('Pending', 'Verified', 'Discrepancy')", "Pending")
    status: Mapped[str] = check_col(String, "status IN ('Pending', 'Scheduled', 'Approved', 'Rejected')", "Pending")
    applied_date: Mapped[str] = mapped_column(Text, nullable=False, server_default=TODAY_DT)
    issue_date: Mapped[str | None] = mapped_column(Text, nullable=True)
    expiry_date: Mapped[str | None] = mapped_column(Text, nullable=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class DrivingLicence(Base):
    __tablename__ = "driving_licences"
    id: Mapped[int] = pk_col()
    application_no: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    licence_number: Mapped[str | None] = mapped_column(String, unique=True, nullable=True)
    applicant_id: Mapped[int] = mapped_column(ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False)
    learner_licence_id: Mapped[int] = mapped_column(ForeignKey("learner_licences.id", ondelete="RESTRICT"), nullable=False)
    vehicle_class: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = check_col(String, "status IN ('Pending', 'Scheduled', 'Approved', 'Rejected', 'Expired', 'Renewed')", "Pending")
    applied_date: Mapped[str] = mapped_column(Text, nullable=False, server_default=TODAY_DT)
    issue_date: Mapped[str | None] = mapped_column(Text, nullable=True)
    validity_date: Mapped[str | None] = mapped_column(Text, nullable=True)
    renewal_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    last_renewed_date: Mapped[str | None] = mapped_column(Text, nullable=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class LicenceExamination(Base):
    __tablename__ = "licence_examinations"
    id: Mapped[int] = pk_col()
    exam_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    licence_type: Mapped[str] = check_col(String, "licence_type IN ('Learner', 'Permanent')")
    learner_licence_id: Mapped[int | None] = mapped_column(ForeignKey("learner_licences.id", ondelete="CASCADE"), nullable=True)
    driving_licence_id: Mapped[int | None] = mapped_column(ForeignKey("driving_licences.id", ondelete="CASCADE"), nullable=True)
    applicant_id: Mapped[int] = mapped_column(ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False)
    scheduled_date: Mapped[str] = mapped_column(Text, nullable=False)
    scheduled_slot: Mapped[str] = mapped_column(Text, nullable=False)
    test_center: Mapped[str] = mapped_column(Text, nullable=False)
    examiner_name: Mapped[str] = mapped_column(Text, nullable=False)
    score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_score: Mapped[int] = mapped_column(Integer, nullable=False, server_default="100")
    result: Mapped[str] = check_col(String, "result IN ('Scheduled', 'Passed', 'Failed', 'Absent')", "Scheduled")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class Vehicle(Base):
    __tablename__ = "vehicles"
    __table_args__ = (
        Index("idx_vehicles_reg", "registration_number"),
        Index("idx_vehicles_owner", "applicant_id"),
        Index("idx_vehicles_chassis", "chassis_number"),
        Index("idx_vehicles_engine", "engine_number"),
    )
    id: Mapped[int] = pk_col()
    registration_number: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    applicant_id: Mapped[int] = mapped_column(ForeignKey("applicants.id", ondelete="RESTRICT"), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String, nullable=False)
    make_model: Mapped[str] = mapped_column(String, nullable=False)
    manufacture_year: Mapped[int] = mapped_column(Integer, nullable=False)
    color: Mapped[str] = mapped_column(String, nullable=False)
    fuel_type: Mapped[str] = check_col(String, "fuel_type IN ('Petrol', 'Diesel', 'Electric', 'CNG', 'Hybrid')")
    chassis_number: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    engine_number: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    registration_date: Mapped[str] = mapped_column(Text, nullable=False, server_default=TODAY_DT)
    registration_validity: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = check_col(String, "status IN ('Active', 'Suspended', 'Transferred', 'Scrapped')", "Active")
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)
    updated_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class OwnershipHistory(Base):
    __tablename__ = "ownership_history"
    id: Mapped[int] = pk_col()
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False)
    previous_owner_id: Mapped[int | None] = mapped_column(ForeignKey("applicants.id", ondelete="SET NULL"), nullable=True)
    new_owner_id: Mapped[int] = mapped_column(ForeignKey("applicants.id", ondelete="RESTRICT"), nullable=False)
    transfer_date: Mapped[str] = mapped_column(Text, nullable=False, server_default=TODAY_DT)
    transfer_reason: Mapped[str] = mapped_column(Text, nullable=False)
    recorded_by: Mapped[int | None] = mapped_column(ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class InsuranceRecord(Base):
    __tablename__ = "insurance_records"
    __table_args__ = (Index("idx_insurance_expiry", "expiry_date"),)
    id: Mapped[int] = pk_col()
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False)
    provider_name: Mapped[str] = mapped_column(String, nullable=False)
    policy_number: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    coverage_type: Mapped[str] = mapped_column(String, nullable=False, server_default="Comprehensive")
    premium_amount: Mapped[float] = mapped_column(Numeric(asdecimal=False), nullable=False)
    start_date: Mapped[str] = mapped_column(Text, nullable=False)
    expiry_date: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = check_col(String, "status IN ('Active', 'Expiring Soon', 'Expired')", "Active")
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class PucRecord(Base):
    __tablename__ = "puc_records"
    __table_args__ = (Index("idx_puc_expiry", "expiry_date"),)
    id: Mapped[int] = pk_col()
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False)
    certificate_number: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    testing_center: Mapped[str] = mapped_column(String, nullable=False)
    co_level: Mapped[float] = mapped_column(Numeric(asdecimal=False), nullable=False)
    hc_level: Mapped[float] = mapped_column(Numeric(asdecimal=False), nullable=False)
    issue_date: Mapped[str] = mapped_column(Text, nullable=False)
    expiry_date: Mapped[str] = mapped_column(Text, nullable=False)
    emission_status: Mapped[str] = check_col(String, "emission_status IN ('Valid', 'Expiring Soon', 'Expired', 'Failed')", "Valid")
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class TrafficFine(Base):
    __tablename__ = "traffic_fines"
    __table_args__ = (Index("idx_fines_status", "payment_status"),)
    id: Mapped[int] = pk_col()
    fine_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False)
    violation_type: Mapped[str] = mapped_column(String, nullable=False)
    violation_description: Mapped[str] = mapped_column(Text, nullable=False)
    location: Mapped[str] = mapped_column(Text, nullable=False)
    fine_amount: Mapped[float] = check_col(Numeric(asdecimal=False), "fine_amount > 0")
    issue_date: Mapped[str] = mapped_column(Text, nullable=False, server_default=TODAY_DT)
    due_date: Mapped[str] = mapped_column(Text, nullable=False)
    payment_status: Mapped[str] = check_col(String, "payment_status IN ('Unpaid', 'Paid', 'Waived')", "Unpaid")
    issued_by: Mapped[int | None] = mapped_column(ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class Payment(Base):
    __tablename__ = "payments"
    __table_args__ = (Index("idx_payments_fine", "fine_id"),)
    id: Mapped[int] = pk_col()
    payment_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    fine_id: Mapped[int] = mapped_column(ForeignKey("traffic_fines.id", ondelete="RESTRICT"), nullable=False)
    amount: Mapped[float] = check_col(Numeric(asdecimal=False), "amount > 0")
    payment_date: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)
    payment_method: Mapped[str] = check_col(String, "payment_method IN ('UPI Simulation', 'Card Simulation', 'NetBanking Simulation', 'Cash Counter')")
    transaction_ref: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    payment_status: Mapped[str] = check_col(String, "payment_status IN ('Completed', 'Pending', 'Failed', 'Refunded')", "Completed")
    recorded_by: Mapped[int | None] = mapped_column(ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class QrReference(Base):
    __tablename__ = "qr_references"
    __table_args__ = (Index("idx_qr_token", "qr_token"),)
    id: Mapped[int] = pk_col()
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), unique=True, nullable=False)
    qr_token: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    issued_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)
    last_scanned_at: Mapped[str | None] = mapped_column(Text, nullable=True)
    scan_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    is_active: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = pk_col()
    category: Mapped[str] = check_col(String, "category IN ('Insurance Expiry', 'PUC Expiry', 'Licence Review', 'Fine Alert', 'System')")
    title: Mapped[str] = mapped_column(Text, nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = check_col(String, "severity IN ('info', 'warning', 'critical')")
    related_entity_type: Mapped[str | None] = mapped_column(String, nullable=True)
    related_entity_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_read: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class ActivityLog(Base):
    __tablename__ = "activity_logs"
    __table_args__ = (Index("idx_activity_created", "created_at"),)
    id: Mapped[int] = pk_col()
    admin_id: Mapped[int | None] = mapped_column(ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    admin_username: Mapped[str] = mapped_column(String, nullable=False)
    action: Mapped[str] = mapped_column(String, nullable=False)
    module: Mapped[str] = mapped_column(String, nullable=False)
    entity_ref: Mapped[str | None] = mapped_column(String, nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, server_default=NOW_TS)


class SystemMeta(Base):
    __tablename__ = "system_meta"
    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)
