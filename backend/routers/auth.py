import hmac
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select, text
from backend.config import settings
from backend.models import Admin
from backend.schemas import BootstrapRequest, ChangePasswordRequest, LoginRequest
from backend.security import CurrentAdmin, DbSession, create_session_token, hash_password, revoke_session_token, verify_password
from backend.services import log_activity

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _admin_payload(admin: Admin) -> dict:
    return {k: getattr(admin, k) for k in ("id", "username", "full_name", "email", "role")}


@router.get("/status")
def auth_status(db: DbSession):
    return {"initialized": (db.scalar(select(func.count(Admin.id))) or 0) > 0, "envPasscodeConfigured": bool(settings.admin_passcode.strip())}


@router.post("/bootstrap", status_code=status.HTTP_201_CREATED)
def bootstrap_admin(body: BootstrapRequest, db: DbSession):
    if settings.admin_passcode.strip():
        raise HTTPException(status_code=403, detail="Admin setup is managed via server ADMIN_PASSCODE configuration.")
    if (db.scalar(select(func.count(Admin.id))) or 0) > 0:
        raise HTTPException(status_code=409, detail="Administrator account already initialized. Please sign in.")
    admin = Admin(
        username=body.username, full_name=body.full_name, email=body.email,
        password_hash=hash_password(body.password), role="super_admin", is_active=1,
        last_login_at=db.scalar(text("SELECT datetime('now')")),
    )
    db.add(admin)
    db.flush()
    token = create_session_token(db, admin.id)
    log_activity(db, admin.id, admin.username, "Initialized System", "Authentication", admin.username, "Created initial super_admin account")
    db.commit()
    return {"token": token, "admin": _admin_payload(admin)}


@router.post("/login")
def login(body: LoginRequest, db: DbSession):
    passcode = settings.admin_passcode.strip()
    if passcode and body.username == "admin" and hmac.compare_digest(body.password, passcode):
        admin = db.scalar(select(Admin).where(Admin.username == "admin"))
        if not admin:
            admin = Admin(username="admin", full_name="Chief RTO Administrator", email="admin@rto-ms.edu", password_hash=hash_password(body.password), role="super_admin", is_active=1)
            db.add(admin)
            db.flush()
        admin.last_login_at = db.scalar(text("SELECT datetime('now')"))
        token = create_session_token(db, admin.id)
        log_activity(db, admin.id, admin.username, "Signed In", "Authentication", admin.username, "Authenticated via server passcode")
        db.commit()
        return {"token": token, "admin": _admin_payload(admin)}

    admin = db.scalar(select(Admin).where(Admin.username == body.username))
    if not admin or not verify_password(body.password, admin.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    if admin.is_active != 1:
        raise HTTPException(status_code=403, detail="This administrator account is disabled.")
    admin.last_login_at = db.scalar(text("SELECT datetime('now')"))
    token = create_session_token(db, admin.id)
    log_activity(db, admin.id, admin.username, "Signed In", "Authentication", admin.username, "Session opened")
    db.commit()
    return {"token": token, "admin": _admin_payload(admin)}


@router.post("/logout")
def logout(admin: CurrentAdmin, db: DbSession):
    revoke_session_token(db, admin.sessionId)
    log_activity(db, admin.id, admin.username, "Signed Out", "Authentication", admin.username, "Session revoked")
    db.commit()
    return {"ok": True}


@router.get("/me")
def me(admin: CurrentAdmin):
    return {"admin": admin.model_dump()}


@router.post("/change-password")
def change_password(body: ChangePasswordRequest, admin_ctx: CurrentAdmin, db: DbSession):
    admin = db.get(Admin, admin_ctx.id)
    if not admin or not verify_password(body.currentPassword, admin.password_hash):
        raise HTTPException(status_code=401, detail="Current password is incorrect.")
    admin.password_hash = hash_password(body.newPassword)
    log_activity(db, admin.id, admin.username, "Changed Password", "Authentication", admin.username, "Password updated")
    db.commit()
    return {"ok": True, "message": "Password updated successfully."}
