# Regional Transport Office Management System (RTO-MS)

> **Educational Simulation Notice**: This application is an academic BCA final-year software engineering project. All driving licences, learner permits, vehicle registrations, traffic fines, QR codes, and payment receipts are fictional demonstration records and are not legally valid government documents or real financial transactions.

## 1. Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `jsPDF` + `jspdf-autotable`, `jsQR` (in-browser QR image/camera decoding), local system font fallbacks (offline-ready)
- **Gateway**: Node.js + Express 4 (`server.ts` executed via `tsx`) listening on `0.0.0.0:3000`, serving Vite middleware in development or `dist/` in production and proxying `/api/*` to FastAPI with `X-Forwarded-Host` preservation
- **Backend**: Python 3.10+, FastAPI, SQLAlchemy 2 ORM, Pydantic v2 (`backend/main.py` via `uvicorn` on `127.0.0.1:8001`), ReportLab (server PDF reports), `qrcode[pil]` (PNG QR generation)
- **Database**: File-backed SQLite (`data/rto_ms.db`) via SQLAlchemy + Python `sqlite3` with enforced foreign keys (`PRAGMA foreign_keys = ON`) and `PRAGMA journal_mode = DELETE`
- **Security**: Argon2id password hashing via `pwdlib[argon2]` (with legacy `scrypt` verification support), PyJWT (`HS256`) session tokens stored in `admin_sessions` (revocable on logout/deletion), parameterized ORM/SQL queries, CSRF origin/header verification (`x-forwarded-host` aware for LAN), and Role-Based Access Control (`super_admin`, `rto_officer`, `inspector`, `clerk`)

## 2. Project Folder Structure

```
/
├── .env.example
├── .gitignore
├── index.html
├── metadata.json
├── package.json
├── requirements.txt
├── README.md
├── PROJECT_DOCUMENTATION.md
├── SETUP_RTO_MS.bat
├── START_RTO_MS.bat
├── STOP_RTO_MS.bat
├── server.ts
├── backend/
│   ├── __init__.py
│   ├── config.py
│   ├── database.py
│   ├── main.py
│   ├── models.py
│   ├── schemas.py
│   ├── security.py
│   ├── seed.py
│   ├── services.py
│   └── routers/
│       ├── __init__.py
│       ├── applicants.py
│       ├── auth.py
│       ├── compliance.py
│       ├── dashboard.py
│       ├── enforcement.py
│       ├── licences.py
│       ├── qr_reports_admin.py
│       └── vehicles.py
├── data/
│   ├── rto_ms.db
│   └── backups/
├── tests/
│   └── test_api.py
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── types.ts
    ├── api/
    │   └── client.ts
    └── components/
        ├── AdministrationView.tsx
        ├── ApplicantsView.tsx
        ├── AuthScreen.tsx
        ├── DashboardView.tsx
        ├── DrivingLicenceView.tsx
        ├── FinesView.tsx
        ├── InsuranceView.tsx
        ├── Layout.tsx
        ├── LearnerLicenceView.tsx
        ├── PaymentsView.tsx
        ├── PucView.tsx
        ├── QrSystemView.tsx
        ├── ReportsView.tsx
        ├── SettingsView.tsx
        ├── VehiclesView.tsx
        └── ui/
            ├── ConfirmDialog.tsx
            ├── Modal.tsx
            ├── StatusTag.tsx
            └── Toast.tsx
```

## 3. Normalized SQLite Database Schema (14 Core Tables + Sessions)

1. `admins` (`id`, `username`, `full_name`, `email`, `password_hash`, `role`, `is_active`, `last_login_at`, `created_at`)
2. `admin_sessions` (`id`, `session_id`, `admin_id`, `expires_at`, `revoked`, `created_at`)
3. `applicants` (`id`, `applicant_code`, `full_name`, `dob`, `gender`, `phone`, `email`, `address`, `registration_date`, `created_at`, `updated_at`)
4. `learner_licences` (`id`, `application_no`, `learner_number`, `applicant_id`, `vehicle_class`, `blood_group`, `doc_id_proof`, `doc_address_proof`, `doc_age_proof`, `doc_medical_cert`, `verification_status`, `status`, `applied_date`, `issue_date`, `expiry_date`, `remarks`, `reviewed_by`, `created_at`)
5. `driving_licences` (`id`, `application_no`, `licence_number`, `applicant_id`, `learner_licence_id`, `vehicle_class`, `status`, `applied_date`, `issue_date`, `validity_date`, `renewal_count`, `last_renewed_date`, `remarks`, `approved_by`, `created_at`)
6. `licence_examinations` (`id`, `exam_code`, `licence_type`, `learner_licence_id`, `driving_licence_id`, `applicant_id`, `scheduled_date`, `scheduled_slot`, `test_center`, `examiner_name`, `score`, `max_score`, `result`, `notes`, `created_at`)
7. `vehicles` (`id`, `registration_number`, `applicant_id`, `vehicle_type`, `make_model`, `manufacture_year`, `color`, `fuel_type`, `chassis_number`, `engine_number`, `registration_date`, `registration_validity`, `status`, `created_at`, `updated_at`)
8. `ownership_history` (`id`, `vehicle_id`, `previous_owner_id`, `new_owner_id`, `transfer_date`, `transfer_reason`, `recorded_by`, `created_at`)
9. `insurance_records` (`id`, `vehicle_id`, `provider_name`, `policy_number`, `coverage_type`, `premium_amount`, `start_date`, `expiry_date`, `status`, `created_at`)
10. `puc_records` (`id`, `vehicle_id`, `certificate_number`, `testing_center`, `co_level`, `hc_level`, `issue_date`, `expiry_date`, `emission_status`, `created_at`)
11. `traffic_fines` (`id`, `fine_code`, `vehicle_id`, `violation_type`, `violation_description`, `location`, `fine_amount`, `issue_date`, `due_date`, `payment_status`, `issued_by`, `created_at`)
12. `payments` (`id`, `payment_code`, `fine_id`, `amount`, `payment_date`, `payment_method`, `transaction_ref`, `payment_status`, `recorded_by`, `created_at`)
13. `qr_references` (`id`, `vehicle_id`, `qr_token`, `issued_at`, `last_scanned_at`, `scan_count`, `is_active`)
14. `notifications` (`id`, `category`, `title`, `message`, `severity`, `related_entity_type`, `related_entity_id`, `is_read`, `created_at`)
15. `activity_logs` (`id`, `admin_id`, `admin_username`, `action`, `module`, `entity_ref`, `details`, `created_at`)

## 4. Installation, Run & Admin Login Setup

On Windows, double-click `SETUP_RTO_MS.bat` followed by `START_RTO_MS.bat` (see `README.md` for offline wheelhouse staging and Wi-Fi LAN setup).

From a terminal:
```bash
npm install
npm run dev     # Starts Express gateway (0.0.0.0:3000) + FastAPI backend (127.0.0.1:8001)
npm run build   # Builds production frontend into dist/
npm run lint    # Runs TypeScript type-checking
```

### Initial Admin Setup
1. Launch the application with an empty `admins` table (and `ADMIN_PASSCODE` unset).
2. Complete the **First-Run Super Admin Setup** form to register your primary `super_admin` username, email, and password (hashed via Argon2id).
3. Alternatively, set `ADMIN_PASSCODE` in `.env` to authenticate as `admin` directly.
4. Once logged in, create additional `rto_officer`, `inspector`, or `clerk` accounts under **System Administration**.

## 5. Verification Test Cases

| ID | Test Case | Expected Result |
|----|-----------|-----------------|
| TC-01 | First-run Super Admin bootstrap & valid login | Account created with Argon2id hash; revocable JWT Bearer session issued |
| TC-02 | Invalid login password | HTTP 401 returned with error alert |
| TC-03 | Applicant CRUD & duplicate email check | Record persists in SQLite; duplicate email rejected (409) |
| TC-04 | Learner checklist verification & approval | Requires `Verified` checklist before issuing `LL-*` |
| TC-05 | Permanent DL workflow & renewal | References approved learner licence; issues `DL-*`; renewal adds 5 years |
| TC-06 | Vehicle registration & duplicate plate prevention | Rejects duplicate registration/chassis/engine numbers (409) |
| TC-07 | Ownership transfer | Atomically updates vehicle owner and appends `ownership_history` |
| TC-08 | Insurance & PUC expiry status sync | Auto-classifies `Active`/`Valid`, `Expiring Soon` (<=30d), and `Expired` |
| TC-09 | Traffic fine & simulated payment | Payment creates `PAY-*` record inside transaction and marks fine `Paid` |
| TC-10 | Public QR compliance check | Returns vehicle/insurance/PUC compliance without exposing personal PII |
| TC-11 | PDF report export | Generates formatted landscape PDF via server ReportLab `/api/reports/{type}/pdf` and client `jsPDF` |
| TC-12 | Database backup & restore | Downloads binary `.db` and `.json`; restores JSON snapshot cleanly |
| TC-13 | Windows/LAN CSRF & empty env resilience | Preserves `X-Forwarded-Host` for LAN origins; falls back cleanly on blank `SESSION_SECRET` |
