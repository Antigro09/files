"""Seed the first admin user and the default project. Idempotent.

Run from the backend/ directory:  python -m app.seed
Requires ADMIN_PASSWORD (and the rest of .env) to be set.
"""
from __future__ import annotations

import sys

from sqlalchemy import select

from . import models, security
from .config import get_settings
from .database import SessionLocal


def main() -> None:
    settings = get_settings()

    if not settings.admin_password:
        sys.exit("ADMIN_PASSWORD must be set in .env before seeding the first admin.")
    if len(settings.admin_password) < settings.min_password_length:
        sys.exit(
            f"ADMIN_PASSWORD must be at least {settings.min_password_length} characters."
        )

    db = SessionLocal()
    try:
        username = settings.admin_username.strip().lower()
        if db.scalar(select(models.User).where(models.User.username == username)):
            print(f"Admin '{username}' already exists — skipping.")
        else:
            db.add(
                models.User(
                    username=username,
                    password_hash=security.hash_password(settings.admin_password),
                    role="admin",
                )
            )
            print(f"Created admin '{username}'.")

        code = settings.default_project_code
        if code and not db.scalar(
            select(models.Project).where(models.Project.code == code)
        ):
            db.add(
                models.Project(
                    code=code,
                    title=settings.default_project_title,
                    description=settings.default_project_description,
                )
            )
            print(f"Created default project '{code}'.")

        db.commit()
        print("Seed complete.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
