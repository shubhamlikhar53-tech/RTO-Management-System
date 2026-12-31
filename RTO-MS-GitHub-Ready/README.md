# RTO-MS | Regional Transport Office Management System

A BCA academic project that simulates common Regional Transport Office workflows through a web-based management interface.

> **Educational simulation only:** all licence, learner permit, vehicle, insurance, PUC, fine, QR and payment records are fictional. This project is not an official government service. Generated documents and QR codes have no legal validity, and the payment module does not process real money.

## Features represented in the application

- Admin sign-in, first-run super-admin setup and role-based access
- Applicant and learner-licence workflows
- Driving-licence and vehicle registration management
- Insurance and PUC compliance tracking
- Traffic enforcement and fine records
- Payment-record management for the simulation
- QR-based record verification
- Dashboard, reports and PDF export

Feature availability and correctness should be verified against the running application.

## Technology stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Gateway:** Node.js, Express and `tsx`
- **Backend API:** Python, FastAPI, SQLAlchemy and Uvicorn
- **Database:** SQLite
- **Security libraries:** `pwdlib` with Argon2, PyJWT, plus application-level CSRF checks

## Requirements

- Windows 10/11 (the included `.bat` scripts are Windows-specific)
- Node.js 20.19 or newer
- Python 3.10 or newer
- Internet access for the initial dependency installation

## Run on Windows

1. Download or clone this repository and open its project folder.
2. Double-click `SETUP_RTO_MS.bat`. It creates a local Python virtual environment, installs Python and Node dependencies, creates a local `.env` file and builds the frontend.
3. Double-click `START_RTO_MS.bat` to launch the app.
4. Open `http://localhost:3006` if the browser does not open automatically.
5. On first launch, use the first-run screen to create the super-admin account.
6. Double-click `STOP_RTO_MS.bat` to stop the services.

The application stores its local SQLite database under `data/`. The database is intentionally not included in this public repository.

## Manual setup

Create and activate a virtual environment, then install backend dependencies:

```bash
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Install frontend dependencies and start the combined gateway/backend launcher:

```bash
npm install
npm run dev
```

The launcher starts the FastAPI backend on `127.0.0.1:8001` and the Express/Vite gateway on port `3006`. For a production frontend bundle, run `npm run build`, then `npm start`.

## Tests and checks

```bash
# Frontend TypeScript check
npm run lint

# Frontend production build
npm run build

# Backend API regression tests
python -m pytest -v tests/test_api.py
```

These commands are provided for verification. A successful build/test result should only be claimed after running them in an environment with the project dependencies installed.

## Configuration and security

- `.env.example` documents optional local configuration. Copy it to `.env` only when needed; never commit `.env`.
- Keep `SESSION_SECRET`, admin passcodes, API keys and all credentials private.
- Do not commit local SQLite databases, backups, real personal information or generated credentials.
- The gateway listens on the LAN interface by default. Use only on a trusted private network. Do not expose it directly to the public internet without HTTPS, hardened deployment configuration and a security review.
- Do not use real applicant data or real government identifiers in this academic demo.

## Repository contents

```text
backend/       FastAPI app, database models, security and API routers
src/           React/TypeScript frontend
tests/         Backend API regression tests
assets/        Application icon assets
*.bat          Windows setup/start/stop scripts
```

## Project status

This repository is prepared as a source-code portfolio snapshot. Runtime behavior, complete workflow correctness, security and deployment readiness have not been independently certified. See the included `PROJECT_DOCUMENTATION.md` for additional project notes.
