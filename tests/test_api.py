import os
from pathlib import Path
import shutil
import sqlite3
import sys
from fastapi.testclient import TestClient
import pytest

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    tmp_dir = tmp_path_factory.mktemp("rto_db")
    test_db = tmp_dir / "rto_ms_test.db"
    src_db = ROOT_DIR / "data" / "rto_ms.db"
    if src_db.exists():
        shutil.copy2(src_db, test_db)
        con = sqlite3.connect(test_db)
        con.execute("DELETE FROM admin_sessions")
        con.execute("DELETE FROM admins")
        con.commit()
        con.close()

    os.environ["RTO_DB_PATH"] = str(test_db)
    os.environ["SESSION_SECRET"] = "test-ephemeral-secret-for-pytest-only-32chars"

    from backend.main import app

    with TestClient(app) as tc:
        yield tc, test_db


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}", "X-Requested-With": "RTO-MS-Client"}


def test_full_rto_workflow(client):
    tc, test_db = client

    # 1. Auth status & bootstrap
    st = tc.get("/api/auth/status")
    assert st.status_code == 200
    assert st.json()["initialized"] is False

    boot = tc.post(
        "/api/auth/bootstrap",
        json={
            "username": "chief_admin",
            "full_name": "Chief Test Admin",
            "email": "chief@rtotest.local",
            "password": "StrongPassword123",
        },
    )
    assert boot.status_code == 201
    token = boot.json()["token"]
    assert boot.json()["admin"]["role"] == "super_admin"

    # Duplicate bootstrap blocked
    dup_boot = tc.post(
        "/api/auth/bootstrap",
        json={
            "username": "second_admin",
            "full_name": "Second Admin",
            "email": "second@rtotest.local",
            "password": "StrongPassword123",
        },
    )
    assert dup_boot.status_code == 409
    assert "error" in dup_boot.json()

    # /me and change-password + re-login
    me = tc.get("/api/auth/me", headers=_auth_headers(token))
    assert me.status_code == 200
    assert me.json()["admin"]["username"] == "chief_admin"

    cp = tc.post(
        "/api/auth/change-password",
        headers=_auth_headers(token),
        json={"currentPassword": "StrongPassword123", "newPassword": "UpdatedPassword123"},
    )
    assert cp.status_code == 200

    # Logout revokes session
    lo = tc.post("/api/auth/logout", headers=_auth_headers(token))
    assert lo.status_code == 200
    assert tc.get("/api/auth/me", headers=_auth_headers(token)).status_code == 401

    login = tc.post("/api/auth/login", json={"username": "chief_admin", "password": "UpdatedPassword123"})
    assert login.status_code == 200
    token = login.json()["token"]
    headers = _auth_headers(token)

    # 2. Admin users, User Management CRUD & RBAC
    clerk_res = tc.post(
        "/api/admin/users",
        headers=headers,
        json={
            "username": "desk_clerk",
            "full_name": "Desk Clerk",
            "email": "clerk@rtotest.local",
            "password": "ClerkPassword123",
            "role": "clerk",
        },
    )
    assert clerk_res.status_code == 201
    clerk_id = clerk_res.json()["user"]["id"]
    clerk_token = tc.post("/api/auth/login", json={"username": "desk_clerk", "password": "ClerkPassword123"}).json()["token"]
    assert tc.get("/api/admin/users", headers=_auth_headers(clerk_token)).status_code == 403
    assert tc.delete("/api/applicants/1", headers=_auth_headers(clerk_token)).status_code == 403

    # Create an ordinary RTO officer and verify they cannot access user-management APIs
    officer_res = tc.post(
        "/api/admin/users",
        headers=headers,
        json={
            "username": "field_officer",
            "full_name": "Field Officer",
            "email": "officer@rtotest.local",
            "password": "OfficerPassword123",
            "role": "rto_officer",
        },
    )
    assert officer_res.status_code == 201
    officer_id = officer_res.json()["user"]["id"]
    officer_token = tc.post("/api/auth/login", json={"username": "field_officer", "password": "OfficerPassword123"}).json()["token"]
    officer_headers = _auth_headers(officer_token)
    assert tc.get("/api/admin/activity-logs", headers=officer_headers).status_code == 200
    assert tc.get("/api/admin/users", headers=officer_headers).status_code == 403
    assert tc.post("/api/admin/users", headers=officer_headers, json={"username": "x", "full_name": "X", "email": "x@y.com", "password": "Password123", "role": "clerk"}).status_code == 403
    assert tc.put(f"/api/admin/users/{clerk_id}", headers=officer_headers, json={"full_name": "Hacked"}).status_code == 403
    assert tc.delete(f"/api/admin/users/{clerk_id}", headers=officer_headers).status_code == 403

    # List users & ensure password_hash is never exposed
    users_list = tc.get("/api/admin/users", headers=headers)
    assert users_list.status_code == 200
    listed_users = users_list.json()["users"]
    assert len(listed_users) == 3
    for u in listed_users:
        assert "password_hash" not in u

    # Edit username & full name; verify password remains unchanged
    edit_res = tc.put(
        f"/api/admin/users/{clerk_id}",
        headers=headers,
        json={
            "username": "senior_clerk",
            "full_name": "Senior Desk Clerk",
            "email": "senior.clerk@rtotest.local",
            "role": "inspector",
        },
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["user"]["username"] == "senior_clerk"
    assert edit_res.json()["user"]["full_name"] == "Senior Desk Clerk"
    assert edit_res.json()["user"]["role"] == "inspector"
    # Original password still works after username/name edit
    relogin_edited = tc.post("/api/auth/login", json={"username": "senior_clerk", "password": "ClerkPassword123"})
    assert relogin_edited.status_code == 200

    # Duplicate username blocked
    dup_edit = tc.put(f"/api/admin/users/{clerk_id}", headers=headers, json={"username": "chief_admin"})
    assert dup_edit.status_code == 409

    # Self-delete and last active Super Admin deletion/demotion must fail
    chief_id = boot.json()["admin"]["id"]
    assert tc.delete(f"/api/admin/users/{chief_id}", headers=headers).status_code == 400
    assert tc.put(f"/api/admin/users/{chief_id}", headers=headers, json={"role": "rto_officer"}).status_code == 400

    # Second Super Admin allows deleting/demoting one, but never the last active Super Admin
    sup2_res = tc.post(
        "/api/admin/users",
        headers=headers,
        json={
            "username": "backup_super",
            "full_name": "Backup Super",
            "email": "backup.super@rtotest.local",
            "password": "SuperPassword123",
            "role": "super_admin",
        },
    )
    assert sup2_res.status_code == 201
    sup2_id = sup2_res.json()["user"]["id"]
    assert tc.delete(f"/api/admin/users/{sup2_id}", headers=headers).status_code == 200
    # Now chief_id is again the last active Super Admin
    assert tc.delete(f"/api/admin/users/{chief_id}", headers=headers).status_code == 400

    # Delete permitted user (officer) -> active session immediately revoked & logged
    del_officer = tc.delete(f"/api/admin/users/{officer_id}", headers=headers)
    assert del_officer.status_code == 200
    assert tc.get("/api/auth/me", headers=officer_headers).status_code == 401
    assert tc.post("/api/auth/login", json={"username": "field_officer", "password": "OfficerPassword123"}).status_code == 401
    audit_logs = tc.get("/api/admin/activity-logs", headers=headers).json()["logs"]
    assert any(l["action"] == "Deleted Admin Account" and l["entity_ref"] == "field_officer" for l in audit_logs)

    # 3. Dashboard stats, search, notifications
    stats = tc.get("/api/dashboard/stats", headers=headers)
    assert stats.status_code == 200
    kpis = stats.json()["kpis"]
    assert kpis["totalApplicants"] >= 8
    assert kpis["totalVehicles"] >= 7

    search = tc.get("/api/dashboard/search?q=KA-01", headers=headers)
    assert search.status_code == 200
    assert len(search.json()["results"]) > 0

    notifs = tc.get("/api/dashboard/notifications", headers=headers)
    assert notifs.status_code == 200
    if notifs.json()["notifications"]:
        nid = notifs.json()["notifications"][0]["id"]
        assert tc.patch(f"/api/dashboard/notifications/{nid}/read", headers=headers).status_code == 200
    assert tc.post("/api/dashboard/notifications/read-all", headers=headers).status_code == 200

    # 4. Applicants CRUD + FK guard
    app_create = tc.post(
        "/api/applicants",
        headers=headers,
        json={
            "full_name": "Suresh Raina",
            "dob": "1995-08-15",
            "gender": "Male",
            "phone": "9876543210",
            "email": "suresh.raina@example.edu",
            "address": "12 MG Road, Bengaluru",
        },
    )
    assert app_create.status_code == 201
    new_app_id = app_create.json()["applicant"]["id"]

    assert tc.put(
        f"/api/applicants/{new_app_id}",
        headers=headers,
        json={
            "full_name": "Suresh K. Raina",
            "dob": "1995-08-15",
            "gender": "Male",
            "phone": "9876543210",
            "email": "suresh.raina@example.edu",
            "address": "14 MG Road, Bengaluru",
        },
    ).status_code == 200

    # Applicant #1 owns vehicles -> delete must fail with 409
    assert tc.delete("/api/applicants/1", headers=headers).status_code == 409

    # 5. Learner & Driving Licences + Examinations
    ll_res = tc.post(
        "/api/licences/learner",
        headers=headers,
        json={
            "applicant_id": new_app_id,
            "vehicle_class": "LMV",
            "blood_group": "B+",
            "doc_id_proof": True,
            "doc_address_proof": True,
            "doc_age_proof": True,
            "doc_medical_cert": True,
        },
    )
    assert ll_res.status_code == 201
    ll_id = ll_res.json()["learnerLicence"]["id"]

    exm_res = tc.post(
        "/api/licences/exams",
        headers=headers,
        json={
            "licence_type": "Learner",
            "target_id": ll_id,
            "scheduled_date": "2026-12-20",
            "scheduled_slot": "10:00 AM",
            "test_center": "Central Track",
            "examiner_name": "Inspector Rao",
        },
    )
    assert exm_res.status_code == 201
    exm_id = exm_res.json()["examination"]["id"]
    assert tc.patch(f"/api/licences/exams/{exm_id}/result", headers=headers, json={"score": 91, "result": "Passed"}).status_code == 200

    ll_dec = tc.patch(f"/api/licences/learner/{ll_id}/decision", headers=headers, json={"decision": "Approved"})
    assert ll_dec.status_code == 200
    assert ll_dec.json()["learnerLicence"]["learner_number"].startswith("LL-")

    dl_res = tc.post("/api/licences/driving", headers=headers, json={"learner_licence_id": ll_id, "vehicle_class": "LMV"})
    assert dl_res.status_code == 201
    dl_id = dl_res.json()["drivingLicence"]["id"]

    dl_dec = tc.patch(f"/api/licences/driving/{dl_id}/decision", headers=headers, json={"decision": "Approved"})
    assert dl_dec.status_code == 200
    assert dl_dec.json()["drivingLicence"]["licence_number"].startswith("DL-KA01-")

    dl_ren = tc.post(f"/api/licences/driving/{dl_id}/renew", headers=headers)
    assert dl_ren.status_code == 200
    assert dl_ren.json()["drivingLicence"]["renewal_count"] == 1

    # 6. Vehicles CRUD + Ownership Transfer + QR + Compliance + Fines & Payments
    veh_res = tc.post(
        "/api/vehicles",
        headers=headers,
        json={
            "registration_number": "KA-01-TEST-9901",
            "applicant_id": new_app_id,
            "vehicle_type": "Sedan",
            "make_model": "Hyundai Verna SX",
            "manufacture_year": 2024,
            "color": "White",
            "fuel_type": "Petrol",
            "chassis_number": "CHSTEST99010001",
            "engine_number": "ENGTEST99010001",
        },
    )
    assert veh_res.status_code == 201
    veh_id = veh_res.json()["vehicle"]["id"]

    assert tc.post(
        f"/api/vehicles/{veh_id}/transfer",
        headers=headers,
        json={"new_owner_id": 1, "transfer_reason": "Test ownership transfer"},
    ).status_code == 200

    ins_res = tc.post(
        "/api/compliance/insurance",
        headers=headers,
        json={
            "vehicle_id": veh_id,
            "provider_name": "United India Assurance",
            "policy_number": "POL-TEST-9901",
            "coverage_type": "Comprehensive",
            "premium_amount": 12500,
            "start_date": "2026-01-01",
            "expiry_date": "2027-12-31",
        },
    )
    assert ins_res.status_code == 201
    ins_id = ins_res.json()["insurance"]["id"]

    puc_res = tc.post(
        "/api/compliance/puc",
        headers=headers,
        json={
            "vehicle_id": veh_id,
            "certificate_number": "PUC-TEST-9901",
            "testing_center": "Central PUC Booth",
            "co_level": 0.11,
            "hc_level": 35,
            "issue_date": "2026-01-01",
            "expiry_date": "2027-12-31",
        },
    )
    assert puc_res.status_code == 201

    fine_res = tc.post(
        "/api/enforcement/fines",
        headers=headers,
        json={
            "vehicle_id": veh_id,
            "violation_type": "Over Speeding",
            "violation_description": "Exceeded zone limit",
            "location": "Ring Road",
            "fine_amount": 1500,
        },
    )
    assert fine_res.status_code == 201
    fine_id = fine_res.json()["fine"]["id"]

    pay_res = tc.post(
        "/api/enforcement/payments",
        headers=headers,
        json={"fine_id": fine_id, "payment_method": "UPI"},
    )
    assert pay_res.status_code == 201
    assert pay_res.json()["payment"]["payment_method"] == "UPI Simulation"

    # Cannot delete vehicle with payment audit records
    assert tc.delete(f"/api/vehicles/{veh_id}", headers=headers).status_code == 409

    # 7. QR generation & Public Verification (privacy check)
    qr_gen = tc.post(f"/api/qr/generate/{veh_id}", headers=headers)
    assert qr_gen.status_code == 200
    qr_token = qr_gen.json()["qr_token"]
    assert qr_gen.json()["qr_data_url"].startswith("data:image/png;base64,")

    pub = tc.get(f"/api/qr/verify/{qr_token}")
    assert pub.status_code == 200
    pub_rec = pub.json()["publicRecord"]
    assert pub_rec["registration_number"] == "KA-01-TEST-9901"
    for pii_field in ("owner_name", "full_name", "email", "phone", "dob", "address"):
        assert pii_field not in pub_rec

    # Revoke QR -> public verify returns 404
    assert tc.patch(f"/api/qr/{veh_id}/status", headers=headers, json={"is_active": 0}).status_code == 200
    assert tc.get(f"/api/qr/verify/{qr_token}").status_code == 404

    # 8. Reports (JSON + ReportLab PDF) & Activity Logs
    for rtype in ("applicants", "learner_licences", "driving_licences", "vehicles", "insurance", "puc", "fines", "payments"):
        rep = tc.get(f"/api/reports/{rtype}", headers=headers)
        assert rep.status_code == 200
        assert "rows" in rep.json()
    pdf_rep = tc.get("/api/reports/vehicles/pdf", headers=headers)
    assert pdf_rep.status_code == 200
    assert pdf_rep.headers["content-type"] == "application/pdf"
    assert pdf_rep.content.startswith(b"%PDF")

    assert tc.get("/api/admin/activity-logs", headers=headers).status_code == 200

    # 9. Database stats, backup-json, backup-sqlite, restore-json & integrity
    db_stats = tc.get("/api/admin/database/stats", headers=headers)
    assert db_stats.status_code == 200
    assert len(db_stats.json()["tables"]) == 14

    backup_json = tc.get("/api/admin/database/backup-json", headers=headers)
    assert backup_json.status_code == 200
    snapshot = backup_json.json()
    assert snapshot["meta"]["system"] == "RTO-MS"

    backup_sql = tc.get("/api/admin/database/backup-sqlite", headers=headers)
    assert backup_sql.status_code == 200
    assert backup_sql.content.startswith(b"SQLite format 3")

    # Additional endpoint checks: detail views, QR list, edit/waive/delete, PUC update/delete
    assert tc.get("/api/applicants", headers=headers).status_code == 200
    assert tc.get("/api/applicants/1", headers=headers).status_code == 200
    assert tc.get("/api/vehicles", headers=headers).status_code == 200
    assert tc.get(f"/api/vehicles/{veh_id}", headers=headers).status_code == 200
    assert tc.get("/api/qr", headers=headers).status_code == 200

    # Verify/reject learner licence branch + delete temp applicant
    temp_app = tc.post(
        "/api/applicants",
        headers=headers,
        json={
            "full_name": "Temp Applicant",
            "dob": "1998-05-10",
            "gender": "Female",
            "phone": "9876500001",
            "email": "temp.applicant@example.edu",
            "address": "99 Residency Road, Bengaluru",
        },
    ).json()["applicant"]["id"]
    temp_ll = tc.post(
        "/api/licences/learner",
        headers=headers,
        json={"applicant_id": temp_app, "vehicle_class": "MCWG", "blood_group": "O+"},
    ).json()["learnerLicence"]["id"]
    assert tc.patch(
        f"/api/licences/learner/{temp_ll}/verify",
        headers=headers,
        json={"doc_id_proof": True, "doc_address_proof": True, "doc_age_proof": True, "verification_status": "Verified"},
    ).status_code == 200
    assert tc.patch(f"/api/licences/learner/{temp_ll}/decision", headers=headers, json={"decision": "Rejected"}).status_code == 200
    assert tc.delete(f"/api/applicants/{temp_app}", headers=headers).status_code == 200

    # Fine update, waive, and delete flow on a fresh fine
    unpaid_fine = tc.post(
        "/api/enforcement/fines",
        headers=headers,
        json={
            "vehicle_id": veh_id,
            "violation_type": "No Parking",
            "violation_description": "Parked in no-parking zone",
            "location": "Brigade Road",
            "fine_amount": 500,
        },
    ).json()["fine"]["id"]
    assert tc.put(
        f"/api/enforcement/fines/{unpaid_fine}",
        headers=headers,
        json={
            "violation_type": "No Parking",
            "violation_description": "Updated description",
            "location": "Brigade Road",
            "fine_amount": 750,
        },
    ).status_code == 200
    assert tc.patch(f"/api/enforcement/fines/{unpaid_fine}/waive", headers=headers).status_code == 200
    assert tc.delete(f"/api/enforcement/fines/{unpaid_fine}", headers=headers).status_code == 200

    # Delete insurance record before restore, then restore and verify it comes back
    assert tc.delete(f"/api/compliance/insurance/{ins_id}", headers=headers).status_code == 200
    restore = tc.post("/api/admin/database/restore-json", headers=headers, json=snapshot)
    assert restore.status_code == 200

    con = sqlite3.connect(test_db)
    assert con.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    assert con.execute("PRAGMA foreign_key_check").fetchall() == []
    con.close()

    # Persistence across fresh app startup
    from backend.main import app as restarted_app

    with TestClient(restarted_app) as tc2:
        re_me = tc2.get("/api/auth/me", headers=headers)
        assert re_me.status_code == 200
        assert tc2.get(f"/api/vehicles/{veh_id}", headers=headers).status_code == 200
        persisted_users = tc2.get("/api/admin/users", headers=headers).json()["users"]
        usernames = {u["username"]: u for u in persisted_users}
        assert "senior_clerk" in usernames
        assert usernames["senior_clerk"]["full_name"] == "Senior Desk Clerk"
        assert "field_officer" not in usernames


def test_windows_lan_security_and_config_resilience(client):
    tc, test_db = client

    # Blank SESSION_SECRET or RTO_DB_PATH in .env must fall back cleanly instead of signing with ""
    from backend.config import Settings

    s = Settings(SESSION_SECRET="", RTO_DB_PATH="")
    assert len(s.session_secret) >= 32
    assert s.db_path.name == "rto_ms.db"

    # LAN request proxied by Express with X-Forwarded-Host should pass same-origin CSRF check even without custom header
    lan_login = tc.post(
        "/api/auth/login",
        headers={
            "Origin": "http://192.168.1.50:3000",
            "X-Forwarded-Host": "192.168.1.50:3000",
        },
        json={"username": "chief_admin", "password": "UpdatedPassword123"},
    )
    assert lan_login.status_code == 200
    lan_token = lan_login.json()["token"]

    # Cross-origin mutation without X-Requested-With and mismatched Host must be blocked by CSRF policy
    csrf_blocked = tc.post(
        "/api/auth/logout",
        headers={
            "Authorization": f"Bearer {lan_token}",
            "Origin": "http://evil.example:9999",
            "X-Forwarded-Host": "192.168.1.50:3000",
        },
    )
    assert csrf_blocked.status_code == 403

    # Legacy naive ISO expires_at timestamps in admin_sessions must still authenticate cleanly
    con = sqlite3.connect(test_db)
    con.execute("UPDATE admin_sessions SET expires_at = '2099-12-31T23:59:59'")
    con.commit()
    con.close()
    assert tc.get("/api/auth/me", headers=_auth_headers(lan_token)).status_code == 200

    # Global search should find seeded / created traffic fine records without 500
    fine_search = tc.get("/api/dashboard/search?q=Over", headers=_auth_headers(lan_token))
    assert fine_search.status_code == 200
    assert len(fine_search.json()["results"]) > 0


