import secrets
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session
from backend.database import iso_today, sync_compliance_statuses
from backend.models import (
    ActivityLog,
    Admin,
    Applicant,
    DrivingLicence,
    InsuranceRecord,
    LearnerLicence,
    LicenceExamination,
    Notification,
    OwnershipHistory,
    Payment,
    PucRecord,
    QrReference,
    SystemMeta,
    TrafficFine,
    Vehicle,
)


def migrate_refined_labels(db: Session) -> None:
    meta = db.get(SystemMeta, "ui_label_refinement_v1")
    if meta and meta.value == "completed":
        return
    for sql in (
        "UPDATE learner_licences SET learner_number = REPLACE(learner_number, 'DEMO-LL-', 'LL-') WHERE learner_number LIKE 'DEMO-LL-%'",
        "UPDATE driving_licences SET licence_number = REPLACE(licence_number, 'DEMO-DL-', 'DL-') WHERE licence_number LIKE 'DEMO-DL-%'",
        """UPDATE insurance_records SET provider_name = CASE provider_name
            WHEN 'Bajaj Demo General' THEN 'Bajaj General Insurance'
            WHEN 'New India Demo Assurance' THEN 'New India Assurance'
            WHEN 'Tata AIG Demo Cover' THEN 'Tata AIG Insurance'
            WHEN 'ICICI Lombard Sim' THEN 'ICICI Lombard General'
            WHEN 'HDFC ERGO Sim' THEN 'HDFC ERGO General'
            WHEN 'Oriental Motor Sim' THEN 'Oriental Motor Insurance'
            ELSE TRIM(REPLACE(provider_name, ' Demo ', ' ')) END
           WHERE provider_name LIKE '%Demo%' OR provider_name LIKE '% Sim'""",
        "UPDATE activity_logs SET entity_ref = REPLACE(entity_ref, 'DEMO-DL-', 'DL-') WHERE entity_ref LIKE 'DEMO-DL-%'",
        "UPDATE activity_logs SET entity_ref = 'System', details = 'Initialized baseline records across system tables' WHERE admin_username = 'system_seed' AND entity_ref = 'RTO-MS'",
        "UPDATE activity_logs SET details = REPLACE(details, 'Simulated payment recorded', 'Payment recorded') WHERE details LIKE 'Simulated payment recorded%'",
    ):
        db.execute(text(sql))
    db.merge(SystemMeta(key="ui_label_refinement_v1", value="completed"))
    db.commit()


def _seed_rows(db: Session, model, cols: tuple[str, ...], rows: list[tuple]) -> None:
    db.add_all(model(**dict(zip(cols, r))) for r in rows)
    db.flush()


def seed_database_if_empty(db: Session) -> None:
    meta = db.get(SystemMeta, "initial_seed_v1")
    if meta and meta.value == "completed":
        sync_compliance_statuses(db)
        return
    if any((db.scalar(select(func.count(m.id))) or 0) > 0 for m in (Applicant, Vehicle, Admin)):
        db.merge(SystemMeta(key="initial_seed_v1", value="completed"))
        db.commit()
        sync_compliance_statuses(db)
        return

    _seed_rows(db, Applicant, ("applicant_code", "full_name", "dob", "gender", "phone", "email", "address", "registration_date"), [
        ("APP-2026-0001", "Aarav Kulkarni", "1996-04-12", "Male", "9845011201", "aarav.kulkarni@example.edu", "42 Indiranagar 2nd Stage, Bengaluru", iso_today(-145)),
        ("APP-2026-0002", "Meera Deshmukh", "1999-09-23", "Female", "9845011202", "meera.deshmukh@example.edu", "18 Koramangala 4th Block, Bengaluru", iso_today(-120)),
        ("APP-2026-0003", "Rohan Chatterjee", "1992-11-05", "Male", "9845011203", "rohan.chatterjee@example.edu", "77 Jayanagar 3rd Block, Bengaluru", iso_today(-95)),
        ("APP-2026-0004", "Ananya Nair", "2001-02-19", "Female", "9845011204", "ananya.nair@example.edu", "14 Malleswaram 8th Cross, Bengaluru", iso_today(-70)),
        ("APP-2026-0005", "Vikramaditya Rao", "1988-07-30", "Male", "9845011205", "vikram.rao@example.edu", "91 Sadashivanagar, Bengaluru", iso_today(-48)),
        ("APP-2026-0006", "Priya Subramanian", "1994-12-08", "Female", "9845011206", "priya.subramanian@example.edu", "29 HSR Layout Sector 2, Bengaluru", iso_today(-25)),
        ("APP-2026-0007", "Kabir Malhotra", "1997-06-14", "Male", "9845011207", "kabir.malhotra@example.edu", "55 Whitefield Main Rd, Bengaluru", iso_today(-12)),
        ("APP-2026-0008", "Divya Menon", "2002-03-27", "Female", "9845011208", "divya.menon@example.edu", "104 JP Nagar 5th Phase, Bengaluru", iso_today(-4)),
    ])
    _seed_rows(db, LearnerLicence, ("application_no", "learner_number", "applicant_id", "vehicle_class", "blood_group", "doc_id_proof", "doc_address_proof", "doc_age_proof", "doc_medical_cert", "verification_status", "status", "applied_date", "issue_date", "expiry_date", "remarks"), [
        ("LL-APP-2026-0001", "LL-2026-0001", 1, "LMV", "O+", 1, 1, 1, 1, "Verified", "Approved", iso_today(-140), iso_today(-132), iso_today(48), "All documents verified"),
        ("LL-APP-2026-0002", "LL-2026-0002", 2, "MCWG", "A+", 1, 1, 1, 1, "Verified", "Approved", iso_today(-115), iso_today(-108), iso_today(72), "Passed online traffic signs quiz"),
        ("LL-APP-2026-0003", "LL-2026-0003", 3, "LMV", "B+", 1, 1, 1, 1, "Verified", "Approved", iso_today(-90), iso_today(-82), iso_today(98), "Eligible for permanent driving test"),
        ("LL-APP-2026-0004", None, 4, "MCWG", "AB+", 1, 1, 1, 0, "Verified", "Scheduled", iso_today(-20), None, None, "Scheduled for learner theory exam"),
        ("LL-APP-2026-0005", "LL-2026-0005", 5, "LMV-TR", "O-", 1, 1, 1, 1, "Verified", "Approved", iso_today(-45), iso_today(-38), iso_today(142), "Commercial learner authorization"),
        ("LL-APP-2026-0006", None, 6, "LMV", "B-", 1, 1, 0, 0, "Pending", "Pending", iso_today(-5), None, None, "Awaiting age proof verification"),
        ("LL-APP-2026-0007", None, 7, "MCWG", "A-", 1, 0, 1, 0, "Discrepancy", "Rejected", iso_today(-11), None, None, "Address proof mismatch with application form"),
    ])
    _seed_rows(db, DrivingLicence, ("application_no", "licence_number", "applicant_id", "learner_licence_id", "vehicle_class", "status", "applied_date", "issue_date", "validity_date", "renewal_count", "last_renewed_date", "remarks"), [
        ("DL-APP-2026-0001", "DL-KA01-2026-0001", 1, 1, "LMV", "Approved", iso_today(-95), iso_today(-88), iso_today(3560), 0, None, "Road test cleared cleanly"),
        ("DL-APP-2026-0002", "DL-KA01-2026-0002", 2, 2, "MCWG", "Approved", iso_today(-70), iso_today(-62), iso_today(3588), 0, None, "Two-wheeler track test passed"),
        ("DL-APP-2026-0003", "DL-KA01-2026-0003", 3, 3, "LMV", "Renewed", iso_today(-60), iso_today(-54), iso_today(3650), 1, iso_today(-2), "Address endorsement & validity renewed"),
        ("DL-APP-2026-0004", None, 5, 5, "LMV-TR", "Scheduled", iso_today(-14), None, None, 0, None, "Practical road test scheduled"),
        ("DL-APP-2026-0005", None, 8, 2, "MCWG", "Pending", iso_today(-2), None, None, 0, None, "Submitted for review"),
    ])
    _seed_rows(db, LicenceExamination, ("exam_code", "licence_type", "learner_licence_id", "driving_licence_id", "applicant_id", "scheduled_date", "scheduled_slot", "test_center", "examiner_name", "score", "max_score", "result", "notes"), [
        ("EXM-2026-0001", "Learner", 1, None, 1, iso_today(-133), "10:00 AM", "Central Zone Track A", "Inspector R. Hegde", 92, 100, "Passed", "Strong knowledge of road signs"),
        ("EXM-2026-0002", "Learner", 2, None, 2, iso_today(-109), "11:30 AM", "Central Zone Track A", "Inspector R. Hegde", 88, 100, "Passed", "Cleared theory assessment"),
        ("EXM-2026-0003", "Learner", 3, None, 3, iso_today(-83), "09:30 AM", "East Zone Kiosk 2", "Inspector S. Shetty", 84, 100, "Passed", "Passed first attempt"),
        ("EXM-2026-0004", "Learner", 4, None, 4, iso_today(3), "10:30 AM", "Central Zone Track A", "Inspector R. Hegde", None, 100, "Scheduled", "Upcoming theory session"),
        ("EXM-2026-0005", "Permanent", None, 1, 1, iso_today(-89), "02:00 PM", "Main Driving Track", "Inspector K. Murthy", 90, 100, "Passed", "Parallel parking and hill start verified"),
        ("EXM-2026-0006", "Permanent", None, 2, 2, iso_today(-63), "03:15 PM", "Two-Wheeler Figure-8", "Inspector S. Shetty", 86, 100, "Passed", "Smooth balance and braking"),
        ("EXM-2026-0007", "Permanent", None, 4, 5, iso_today(4), "11:00 AM", "Heavy Track Bay 1", "Inspector K. Murthy", None, 100, "Scheduled", "Commercial vehicle road test"),
    ])
    _seed_rows(db, Vehicle, ("registration_number", "applicant_id", "vehicle_type", "make_model", "manufacture_year", "color", "fuel_type", "chassis_number", "engine_number", "registration_date", "registration_validity", "status"), [
        ("KA-01-SIM-1042", 1, "Sedan", "Honda City ZX", 2023, "Metallic Silver", "Petrol", "CHS2023HND104291", "ENG2023HND882101", iso_today(-130), iso_today(5345), "Active"),
        ("KA-01-SIM-2287", 2, "Two Wheeler", "Ather 450X Gen3", 2024, "Space Grey", "Electric", "CHS2024ATH228710", "ENG2024ATH441209", iso_today(-105), iso_today(5370), "Active"),
        ("KA-05-SIM-3910", 3, "SUV", "Tata Nexon EV Max", 2024, "Intensi Teal", "Electric", "CHS2024TAT391044", "ENG2024TAT770212", iso_today(-80), iso_today(5395), "Active"),
        ("KA-03-SIM-5120", 5, "Light Commercial", "Ashok Leyland Dost+", 2022, "Fleet White", "Diesel", "CHS2022ASH512033", "ENG2022ASH990145", iso_today(-40), iso_today(5435), "Active"),
        ("KA-02-SIM-6614", 4, "Hatchback", "Maruti Swift VXi", 2021, "Pearl Arctic White", "CNG", "CHS2021MRZ661488", "ENG2021MRZ331900", iso_today(-65), iso_today(5410), "Active"),
        ("KA-04-SIM-7741", 6, "SUV", "Toyota Hyryder", 2025, "Midnight Black", "Hybrid", "CHS2025TYT774122", "ENG2025TYT552301", iso_today(-20), iso_today(5455), "Active"),
        ("KA-01-SIM-8890", 7, "Two Wheeler", "Royal Enfield Classic 350", 2023, "Signals Marsh Grey", "Petrol", "CHS2023REN889011", "ENG2023REN118422", iso_today(-10), iso_today(5465), "Active"),
    ])
    _seed_rows(db, OwnershipHistory, ("vehicle_id", "previous_owner_id", "new_owner_id", "transfer_date", "transfer_reason"), [
        (1, None, 1, iso_today(-130), "Initial dealership registration"), (5, 3, 4, iso_today(-32), "Private resale transfer verified"), (4, None, 5, iso_today(-40), "Commercial fleet registration"),
    ])
    _seed_rows(db, InsuranceRecord, ("vehicle_id", "provider_name", "policy_number", "coverage_type", "premium_amount", "start_date", "expiry_date", "status"), [
        (1, "National Motor Assurance", "POL-SIM-900101", "Comprehensive", 14200, iso_today(-130), iso_today(235), "Active"),
        (2, "Bajaj General Insurance", "POL-SIM-900102", "Zero Depreciation", 4800, iso_today(-350), iso_today(15), "Expiring Soon"),
        (3, "ICICI Lombard General", "POL-SIM-900103", "EV Comprehensive", 18500, iso_today(-80), iso_today(285), "Active"),
        (4, "New India Assurance", "POL-SIM-900104", "Commercial Third Party", 11600, iso_today(-380), iso_today(-15), "Expired"),
        (5, "HDFC ERGO General", "POL-SIM-900105", "Comprehensive", 9400, iso_today(-345), iso_today(20), "Expiring Soon"),
        (6, "Tata AIG Insurance", "POL-SIM-900106", "Return to Invoice", 22100, iso_today(-20), iso_today(345), "Active"),
        (7, "Oriental Motor Insurance", "POL-SIM-900107", "Third Party", 2800, iso_today(-10), iso_today(355), "Active"),
    ])
    _seed_rows(db, PucRecord, ("vehicle_id", "certificate_number", "testing_center", "co_level", "hc_level", "issue_date", "expiry_date", "emission_status"), [
        (1, "PUC-SIM-400101", "Indiranagar Emission Bay", 0.12, 42, iso_today(-130), iso_today(235), "Valid"),
        (2, "PUC-SIM-400102", "EV Exempt Verification Desk", 0.0, 0, iso_today(-105), iso_today(260), "Valid"),
        (3, "PUC-SIM-400103", "EV Exempt Verification Desk", 0.0, 0, iso_today(-80), iso_today(285), "Valid"),
        (4, "PUC-SIM-400104", "Peenya Commercial Test Center", 0.48, 130, iso_today(-195), iso_today(-15), "Expired"),
        (5, "PUC-SIM-400105", "Malleswaram Eco Check", 0.19, 68, iso_today(-170), iso_today(10), "Expiring Soon"),
        (6, "PUC-SIM-400106", "HSR Green Station", 0.08, 25, iso_today(-20), iso_today(345), "Valid"),
        (7, "PUC-SIM-400107", "Whitefield Emission Booth", 0.24, 90, iso_today(-168), iso_today(12), "Expiring Soon"),
    ])
    _seed_rows(db, TrafficFine, ("fine_code", "vehicle_id", "violation_type", "violation_description", "location", "fine_amount", "issue_date", "due_date", "payment_status"), [
        ("CHLN-2026-0001", 1, "Over Speeding", "Recorded at 78 km/h in a 50 km/h urban zone", "Outer Ring Road Bellandur", 1000, iso_today(-42), iso_today(-27), "Paid"),
        ("CHLN-2026-0002", 4, "Expired PUC", "Operating light commercial vehicle without valid emission certificate", "Tumkur Highway Toll Plaza", 2000, iso_today(-10), iso_today(5), "Unpaid"),
        ("CHLN-2026-0003", 5, "Signal Jumping", "Crossed stop line after red signal activation", "MG Road Anil Kumble Circle", 1000, iso_today(-28), iso_today(-13), "Paid"),
        ("CHLN-2026-0004", 7, "No Helmet", "Rider observed without protective headgear", "Whitefield ITPL Main Rd", 500, iso_today(-6), iso_today(9), "Unpaid"),
        ("CHLN-2026-0005", 4, "No Valid Insurance", "Commercial vehicle insurance lapsed beyond grace window", "Peenya Industrial Gate", 2000, iso_today(-4), iso_today(11), "Unpaid"),
        ("CHLN-2026-0006", 2, "Wrong Side Parking", "Parked in designated bus priority lane", "Koramangala 80ft Road", 500, iso_today(-18), iso_today(-3), "Paid"),
    ])
    _seed_rows(db, Payment, ("payment_code", "fine_id", "amount", "payment_date", "payment_method", "transaction_ref", "payment_status"), [
        ("PAY-2026-0001", 1, 1000, f"{iso_today(-40)} 14:22:00", "UPI Simulation", "TXN-SIM-8821041", "Completed"),
        ("PAY-2026-0002", 3, 1000, f"{iso_today(-25)} 11:05:00", "Card Simulation", "TXN-SIM-8821089", "Completed"),
        ("PAY-2026-0003", 6, 500, f"{iso_today(-16)} 16:40:00", "NetBanking Simulation", "TXN-SIM-8821132", "Completed"),
    ])
    _seed_rows(db, QrReference, ("vehicle_id", "qr_token", "scan_count", "is_active"), [(vid, f"RTO-QR-{secrets.token_hex(8).upper()}", vid * 2 if vid <= 3 else 0, 1) for vid in range(1, 8)])
    _seed_rows(db, Notification, ("category", "title", "message", "severity", "related_entity_type", "related_entity_id"), [
        ("Insurance Expiry", "Insurance Expired: KA-03-SIM-5120", "Policy POL-SIM-900104 expired 15 days ago. Immediate renewal required.", "critical", "insurance", 4),
        ("Insurance Expiry", "Insurance Expiring Soon: KA-01-SIM-2287", "Policy POL-SIM-900102 expires within 15 days.", "warning", "insurance", 2),
        ("PUC Expiry", "PUC Expired: KA-03-SIM-5120", "Emission certificate PUC-SIM-400104 has expired.", "critical", "puc", 4),
        ("PUC Expiry", "PUC Expiring Soon: KA-02-SIM-6614", "Emission certificate PUC-SIM-400105 expires within 10 days.", "warning", "puc", 5),
        ("Licence Review", "Pending Learner Application: LL-APP-2026-0006", "Priya Subramanian awaits age proof verification.", "info", "learner_licence", 6),
        ("Fine Alert", "3 Unpaid Traffic Violations Open", "Total pending fine balance of ₹4,500 across 2 registered vehicles.", "warning", "traffic_fines", 2),
    ])
    _seed_rows(db, ActivityLog, ("admin_username", "action", "module", "entity_ref", "details"), [
        ("system_seed", "Initial Seed", "Database", "System", "Initialized baseline records across system tables"),
        ("system_seed", "Approved Licence", "Driving Licence", "DL-KA01-2026-0003", "Renewed driving licence validity for Rohan Chatterjee"),
        ("system_seed", "Recorded Payment", "Payments", "PAY-2026-0003", "Payment recorded for CHLN-2026-0006"),
    ])
    db.merge(SystemMeta(key="initial_seed_v1", value="completed"))
    db.commit()
    sync_compliance_statuses(db)
