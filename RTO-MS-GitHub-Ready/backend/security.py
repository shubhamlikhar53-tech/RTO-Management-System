from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Annotated
from urllib.parse import urlparse
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from backend.config import settings
from backend.database import get_db
from backend.models import Admin, AdminSession

password_hasher = PasswordHash((Argon2Hasher(),))
bearer_scheme = HTTPBearer(auto_error=False)
DbSession = Annotated[Session, Depends(get_db)]


class AuthenticatedAdmin(BaseModel):
    id: int
    username: str
    full_name: str
    email: str
    role: str
    sessionId: str


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, stored_hash: str) -> bool:
    if stored_hash.startswith("$argon2"):
        try:
            return password_hasher.verify(password, stored_hash)
        except Exception:
            return False
    parts = stored_hash.split(":")
    if len(parts) == 2 and all(parts):
        try:
            derived = hashlib.scrypt(password.encode(), salt=parts[0].encode(), n=16384, r=8, p=1, dklen=64)
            return hmac.compare_digest(derived, bytes.fromhex(parts[1]))
        except ValueError:
            return False
    return False


def create_session_token(db: Session, admin_id: int) -> str:
    session_id = secrets.token_hex(24)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.session_ttl_hours)
    db.add(AdminSession(session_id=session_id, admin_id=admin_id, expires_at=expires_at.isoformat(), revoked=0))
    db.flush()
    return jwt.encode({"sub": str(admin_id), "sid": session_id, "exp": expires_at}, settings.session_secret, algorithm=settings.jwt_algorithm)


def revoke_session_token(db: Session, session_id: str) -> None:
    db.execute(update(AdminSession).where(AdminSession.session_id == session_id).values(revoked=1))


def get_current_admin(creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)], db: DbSession) -> AuthenticatedAdmin:
    if not creds or creds.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        decoded = jwt.decode(creds.credentials, settings.session_secret, algorithms=[settings.jwt_algorithm])
        admin_id, session_id = int(decoded["sub"]), str(decoded["sid"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    row = db.execute(select(AdminSession, Admin).join(Admin, Admin.id == AdminSession.admin_id).where(AdminSession.session_id == session_id, Admin.id == admin_id)).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    sess, admin = row
    exp = datetime.fromisoformat(sess.expires_at)
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if sess.revoked == 1 or admin.is_active != 1 or exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    return AuthenticatedAdmin(id=admin.id, username=admin.username, full_name=admin.full_name, email=admin.email, role=admin.role, sessionId=sess.session_id)


def require_roles(*allowed_roles: str):
    def _dep(admin: Annotated[AuthenticatedAdmin, Depends(get_current_admin)]) -> AuthenticatedAdmin:
        if allowed_roles and admin.role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role permissions for this operation")
        return admin

    return _dep


CurrentAdmin = Annotated[AuthenticatedAdmin, Depends(get_current_admin)]
SuperAdmin = Annotated[AuthenticatedAdmin, Depends(require_roles("super_admin"))]
OfficerAdmin = Annotated[AuthenticatedAdmin, Depends(require_roles("super_admin", "rto_officer"))]
StaffAdmin = Annotated[AuthenticatedAdmin, Depends(require_roles("super_admin", "rto_officer", "clerk"))]
InspectorAdmin = Annotated[AuthenticatedAdmin, Depends(require_roles("super_admin", "rto_officer", "inspector"))]
ComplianceWriter = Annotated[AuthenticatedAdmin, Depends(require_roles("super_admin", "rto_officer", "inspector", "clerk"))]


def check_csrf_request(request: Request) -> str | None:
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        host = request.headers.get("x-forwarded-host") or request.headers.get("host")
        if origin and host:
            parsed = urlparse(origin)
            if not parsed.netloc:
                return "Invalid request origin"
            if parsed.netloc != host and request.headers.get("x-requested-with") != "RTO-MS-Client":
                return "Cross-origin request blocked by CSRF policy"
    return None
