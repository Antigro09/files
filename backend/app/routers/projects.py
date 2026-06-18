"""Projects: public read, admin-only create/update/delete."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DBSession

from .. import models
from ..dependencies import get_admin_with_csrf, get_db
from ..schemas import ProjectIn, ProjectOut

router = APIRouter(prefix="/api/projects", tags=["projects"])


def _by_code(db: DBSession, code: str) -> models.Project | None:
    return db.scalar(
        select(models.Project).where(func.lower(models.Project.code) == code.lower())
    )


@router.get("", response_model=list[ProjectOut])
def list_projects(db: DBSession = Depends(get_db)) -> list[models.Project]:
    return list(
        db.scalars(select(models.Project).order_by(models.Project.created_at.asc())).all()
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectIn,
    admin: models.User = Depends(get_admin_with_csrf),
    db: DBSession = Depends(get_db),
) -> models.Project:
    if _by_code(db, payload.code) is not None:
        raise HTTPException(status_code=409, detail="A project with this code already exists.")
    project = models.Project(
        code=payload.code,
        title=payload.title,
        description=payload.description,
        created_by=admin.id,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.put("/{code}", response_model=ProjectOut)
def update_project(
    code: str,
    payload: ProjectIn,
    admin: models.User = Depends(get_admin_with_csrf),
    db: DBSession = Depends(get_db),
) -> models.Project:
    project = _by_code(db, code)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    if payload.code.lower() != code.lower() and _by_code(db, payload.code) is not None:
        raise HTTPException(status_code=409, detail="A project with this code already exists.")
    project.code = payload.code
    project.title = payload.title
    project.description = payload.description
    db.commit()
    db.refresh(project)
    return project


@router.delete("/{code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    code: str,
    admin: models.User = Depends(get_admin_with_csrf),
    db: DBSession = Depends(get_db),
) -> Response:
    project = _by_code(db, code)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    db.delete(project)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
