"""FastAPI dependencies: DB session, session/auth resolution and CSRF checks."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from . import models, security
from .config import get_settings
from .database import SessionLocal

settings = get_settings()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated"
    )


def get_current_session(
    request: Request, db: DBSession = Depends(get_db)
) -> models.Session:
    """Resolve and validate the session cookie. Enforces idle + absolute expiry."""
    token = request.cookies.get(settings.session_cookie_name)
    if not token:
        raise _unauthorized()

    sess = db.scalar(
        select(models.Session).where(
            models.Session.token_hash == security.hash_token(token)
        )
    )
    if sess is None:
        raise _unauthorized()

    now = _now()
    idle_deadline = sess.last_seen_at + timedelta(minutes=settings.session_idle_minutes)
    if sess.expires_at <= now or idle_deadline <= now:
        db.delete(sess)
        db.commit()
        raise _unauthorized()

    sess.last_seen_at = now
    db.commit()
    return sess


def get_current_admin(
    sess: models.Session = Depends(get_current_session),
    db: DBSession = Depends(get_db),
) -> models.User:
    """Read-only admin guard (no CSRF) — use on safe GET endpoints."""
    user = db.get(models.User, sess.user_id)
    if user is None or not user.is_active:
        raise _unauthorized()
    return user


def get_admin_with_csrf(
    request: Request,
    sess: models.Session = Depends(get_current_session),
    db: DBSession = Depends(get_db),
) -> models.User:
    """Admin guard for state-changing requests — also enforces the CSRF token."""
    header = request.headers.get("x-csrf-token", "")
    if not header or not secrets.compare_digest(header, sess.csrf_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Invalid or missing CSRF token"
        )
    user = db.get(models.User, sess.user_id)
    if user is None or not user.is_active:
        raise _unauthorized()
    return user
