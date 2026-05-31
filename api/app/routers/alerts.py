from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import get_current_user
from app.exceptions import NotFoundError
from app.models.user import User
from app.repositories.alert_repository import AlertRepository
from app.schemas.alert import (
    AlertListItem,
    AlertResponse,
    AssignRequest,
    DismissRequest,
    NoteRequest,
    ResolveRequest,
    TimelineEntry,
)
from app.services.alert_service import AlertService

router = APIRouter(prefix="/alerts", tags=["alerts"])


def _make_list_item(alert, device, assignee) -> AlertListItem:
    return AlertListItem(
        id=alert.id,
        device_id=alert.device_id,
        device_name=device.name,
        device_location=device.location,
        alert_type=alert.alert_type,
        severity=alert.severity,
        title=alert.title,
        status=alert.status,
        timestamp_utc=alert.timestamp_utc,
        timestamp_local=alert.timestamp_local,
        assigned_to=alert.assigned_to,
        assignee_name=assignee.name if assignee else None,
        reading_value=alert.reading_value,
        threshold=alert.threshold,
        reading_name=alert.reading_name,
    )


@router.get("", response_model=list[AlertListItem])
def list_alerts(
    severity: Annotated[list[str] | None, Query()] = None,
    status: Annotated[list[str] | None, Query()] = None,
    device_id: str | None = None,
    assigned_to: str | None = None,
    q: str | None = None,
    from_: Annotated[int | None, Query(alias="from")] = None,
    to: int | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AlertListItem]:
    repo = AlertRepository(db)
    rows = repo.list_by_company(
        company=current_user.company,
        severity=severity,
        status=status,
        device_id=device_id,
        assigned_to=assigned_to,
        q=q,
        from_ms=from_,
        to_ms=to,
    )
    return [_make_list_item(a, d, u) for a, d, u in rows]


@router.get("/{alert_id}", response_model=AlertResponse)
def get_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    repo = AlertRepository(db)
    result = repo.get_by_id_and_company(alert_id, current_user.company)
    if result is None:
        raise NotFoundError(detail=f"Alert '{alert_id}' not found.")
    alert, device, assignee = result
    timeline = repo.get_timeline(alert.id)
    return AlertResponse(
        id=alert.id,
        device_id=alert.device_id,
        device_name=device.name,
        device_location=device.location,
        alert_type=alert.alert_type,
        severity=alert.severity,
        title=alert.title,
        status=alert.status,
        timestamp_utc=alert.timestamp_utc,
        timestamp_local=alert.timestamp_local,
        assigned_to=alert.assigned_to,
        assignee_name=assignee.name if assignee else None,
        reading_value=alert.reading_value,
        threshold=alert.threshold,
        reading_name=alert.reading_name,
        acknowledged_at=alert.acknowledged_at,
        resolved_at=alert.resolved_at,
        resolution_type=alert.resolution_type,
        resolution_root_cause=alert.resolution_root_cause,
        resolution_action_taken=alert.resolution_action_taken,
        resolution_preventive_measures=alert.resolution_preventive_measures,
        resolution_time_spent_minutes=alert.resolution_time_spent_minutes,
        timeline=[
            TimelineEntry(
                id=t.id,
                timestamp=t.timestamp,
                action=t.action,
                user_name=t.user_name,
                details=t.details,
                note=t.note,
            )
            for t in timeline
        ],
    )


@router.post("/{alert_id}/acknowledge", response_model=AlertResponse)
def acknowledge_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    svc = AlertService(db, current_user)
    return svc.acknowledge(alert_id)


@router.post("/{alert_id}/assign", response_model=AlertResponse)
def assign_alert(
    alert_id: str,
    data: AssignRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    svc = AlertService(db, current_user)
    return svc.assign(alert_id, data)


@router.post("/{alert_id}/resolve", response_model=AlertResponse)
def resolve_alert(
    alert_id: str,
    data: ResolveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    svc = AlertService(db, current_user)
    return svc.resolve(alert_id, data)


@router.post("/{alert_id}/notes", response_model=AlertResponse)
def add_note(
    alert_id: str,
    data: NoteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    svc = AlertService(db, current_user)
    return svc.add_note(alert_id, data)


@router.post("/{alert_id}/dismiss", response_model=AlertResponse)
def dismiss_alert(
    alert_id: str,
    data: DismissRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    svc = AlertService(db, current_user)
    return svc.dismiss(alert_id, data)


@router.post("/{alert_id}/reopen", response_model=AlertResponse)
def reopen_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    svc = AlertService(db, current_user)
    return svc.reopen(alert_id)
