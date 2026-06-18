"""Quote submissions: public create, admin-only list/update/delete."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from .. import models, security
from ..config import get_settings
from ..dependencies import get_admin_with_csrf, get_current_admin, get_db
from ..ratelimit import limiter
from ..schemas import QuoteIn, QuoteOut, QuoteStatusUpdate

settings = get_settings()
router = APIRouter(prefix="/api/quotes", tags=["quotes"])


@router.post("", response_model=QuoteOut, status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.quote_rate_limit)
def create_quote(
    request: Request,
    payload: QuoteIn,
    db: DBSession = Depends(get_db),
) -> models.QuoteSubmission:
    ip = request.client.host if request.client else None
    quote = models.QuoteSubmission(
        name=payload.name,
        email=str(payload.email),
        phone=payload.phone,
        company=payload.company,
        client_type=payload.client_type,
        square_footage=payload.square_footage,
        address=payload.address,
        dark_rooms=payload.dark_rooms,
        exterior_scan=payload.exterior_scan,
        vision_markers=payload.vision_markers,
        notes=payload.notes,
        needed_by=payload.needed_by,
        urgency=payload.urgency,
        status="new",
        ip_hash=security.hash_ip(ip),
    )
    db.add(quote)
    db.commit()
    db.refresh(quote)
    return quote


@router.get("", response_model=list[QuoteOut])
def list_quotes(
    admin: models.User = Depends(get_current_admin),
    db: DBSession = Depends(get_db),
) -> list[models.QuoteSubmission]:
    return list(
        db.scalars(
            select(models.QuoteSubmission).order_by(
                models.QuoteSubmission.submitted_at.desc()
            )
        ).all()
    )


@router.patch("/{quote_id}", response_model=QuoteOut)
def update_quote_status(
    quote_id: int,
    payload: QuoteStatusUpdate,
    admin: models.User = Depends(get_admin_with_csrf),
    db: DBSession = Depends(get_db),
) -> models.QuoteSubmission:
    quote = db.get(models.QuoteSubmission, quote_id)
    if quote is None:
        raise HTTPException(status_code=404, detail="Submission not found.")
    quote.status = payload.status
    db.commit()
    db.refresh(quote)
    return quote


@router.delete("/{quote_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quote(
    quote_id: int,
    admin: models.User = Depends(get_admin_with_csrf),
    db: DBSession = Depends(get_db),
) -> Response:
    quote = db.get(models.QuoteSubmission, quote_id)
    if quote is None:
        raise HTTPException(status_code=404, detail="Submission not found.")
    db.delete(quote)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
