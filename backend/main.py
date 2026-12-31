from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from backend.database import init_db
from backend.routers import applicants, auth, compliance, dashboard, enforcement, licences, qr_reports_admin, vehicles
from backend.security import check_csrf_request


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="RTO Management System API", version="2.0.0", lifespan=lifespan)


@app.middleware("http")
async def csrf_middleware(request: Request, call_next):
    if request.url.path.startswith("/api"):
        err = check_csrf_request(request)
        if err:
            return JSONResponse(status_code=403, content={"error": err})
    return await call_next(request)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"error": str(exc.detail)})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    msg = str(first.get("msg", "Invalid request payload.")).replace("Value error, ", "")
    return JSONResponse(status_code=400, content={"error": msg})


@app.exception_handler(Exception)
async def generic_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(status_code=500, content={"error": "An unexpected internal error occurred."})


@app.get("/api/health")
def health():
    return {"ok": True}


for r in (
    auth.router,
    dashboard.router,
    applicants.router,
    licences.router,
    vehicles.router,
    compliance.router,
    enforcement.router,
    qr_reports_admin.router,
):
    app.include_router(r)
