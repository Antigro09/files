"""Authentication: login, logout, session info, password change."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from .. import models, security
from ..config import get_settings
from ..dependencies import get_admin_with_csrf, get_current_session, get_db
from ..ratelimit import limiter
from ..schemas import AuthResponse, ChangePasswordRequest, LoginRequest

settings = get_settings()
router = APIRouter(prefix="/api/auth", tags=["auth"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _audit(db: DBSession, user_id: int | None, action: str, detail: str, ip: str | None) -> None:
    db.add(models.AuditLog(user_id=user_id, action=action, detail=detail, ip=ip))


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_absolute_hours * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )


@router.post("/login", response_model=AuthResponse)
@limiter.limit(settings.login_rate_limit)
def login(
    request: Request,
    response: Response,
    payload: LoginRequest,
    db: DBSession = Depends(get_db),
) -> AuthResponse:
    username = payload.username.strip().lower()
    ip = _client_ip(request)
    now = _now()

    user = db.scalar(select(models.User).where(models.User.username == username))

    if user is not None and user.locked_until is not None and user.locked_until > now:
        _audit(db, user.id, "login_blocked", "account locked", ip)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Account temporarily locked due to failed attempts. Try again later.",
        )

    password_ok = security.verify_password(
        user.password_hash if user else None, payload.password
    )

    if not password_ok or user is None or not user.is_active:
        if user is not None:
            user.failed_login_count += 1
            if user.failed_login_count >= settings.max_login_attempts:
                user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
                user.failed_login_count = 0
                _audit(db, user.id, "account_locked", "max attempts reached", ip)
            else:
                _audit(db, user.id, "login_failed", "bad password", ip)
            db.commit()
        # Generic message — never reveal whether the username exists.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    # Success — reset counters, rotate hash if Argon2 params changed, issue session.
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    if security.needs_rehash(user.password_hash):
        user.password_hash = security.hash_password(payload.password)

    token = security.generate_token()
    csrf = security.generate_token()
    db.add(
        models.Session(
            token_hash=security.hash_token(token),
            csrf_token=csrf,
            user_id=user.id,
            created_at=now,
            expires_at=now + timedelta(hours=settings.session_absolute_hours),
            last_seen_at=now,
            user_agent=(request.headers.get("user-agent") or "")[:300],
            ip=ip,
        )
    )
    _audit(db, user.id, "login", "success", ip)
    db.commit()

    _set_session_cookie(response, token)
    return AuthResponse(username=user.username, role=user.role, csrf_token=csrf)


@router.post("/logout")
def logout(
    response: Response,
    sess: models.Session = Depends(get_current_session),
    db: DBSession = Depends(get_db),
) -> dict:
    user_id = sess.user_id
    db.delete(sess)
    _audit(db, user_id, "logout", "", None)
    db.commit()
    response.delete_cookie(settings.session_cookie_name, path="/")
    return {"ok": True}


@router.get("/me", response_model=AuthResponse)
def me(
    sess: models.Session = Depends(get_current_session),
    db: DBSession = Depends(get_db),
) -> AuthResponse:
    user = db.get(models.User, sess.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    return AuthResponse(username=user.username, role=user.role, csrf_token=sess.csrf_token)


@router.post("/change-password")
def change_password(
    request: Request,
    payload: ChangePasswordRequest,
    sess: models.Session = Depends(get_current_session),
    user: models.User = Depends(get_admin_with_csrf),
    db: DBSession = Depends(get_db),
) -> dict:
    if not security.verify_password(user.password_hash, payload.current_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if len(payload.new_password) < settings.min_password_length:
        raise HTTPException(
            status_code=400,
            detail=f"New password must be at least {settings.min_password_length} characters.",
        )
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=400, detail="New password must differ from the current one."
        )

    user.password_hash = security.hash_password(payload.new_password)
    # Revoke every other session for this user (keep the current one logged in).
    for other in list(user.sessions):
        if other.id != sess.id:
            db.delete(other)
    _audit(db, user.id, "password_changed", "", _client_ip(request))
    db.commit()
    return {"ok": True}
