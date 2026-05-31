from sqlalchemy.orm import Session

from app.models.alert import Alert
from app.models.alert_timeline import AlertTimeline
from app.models.device import Device
from app.models.user import User
from app.repositories.base import BaseRepository


class AlertRepository(BaseRepository):
    def __init__(self, db: Session):
        super().__init__(db)

    def list_by_company(
        self,
        company: str,
        severity: list[str] | None = None,
        status: list[str] | None = None,
        device_id: str | None = None,
        assigned_to: str | None = None,
        q: str | None = None,
        from_ms: int | None = None,
        to_ms: int | None = None,
    ) -> list[tuple[Alert, Device, User | None]]:
        query = (
            self.db.query(Alert, Device, User)
            .join(Device, Alert.device_id == Device.device_id)
            .outerjoin(User, Alert.assigned_to == User.id)
            .filter(Device.company == company)
        )
        if severity:
            query = query.filter(Alert.severity.in_(severity))
        if status:
            query = query.filter(Alert.status.in_(status))
        if device_id:
            query = query.filter(Alert.device_id == device_id)
        if assigned_to:
            query = query.filter(Alert.assigned_to == assigned_to)
        if q:
            pattern = f"%{q}%"
            query = query.filter(
                Alert.title.ilike(pattern) | Alert.device_id.ilike(pattern)
            )
        if from_ms is not None:
            query = query.filter(Alert.timestamp_utc >= from_ms)
        if to_ms is not None:
            query = query.filter(Alert.timestamp_utc <= to_ms)
        query = query.order_by(Alert.timestamp_utc.desc())
        return query.all()

    def get_by_id_and_company(
        self, alert_id: str, company: str
    ) -> tuple[Alert, Device, User | None] | None:
        result = (
            self.db.query(Alert, Device, User)
            .join(Device, Alert.device_id == Device.device_id)
            .outerjoin(User, Alert.assigned_to == User.id)
            .filter(Alert.id == alert_id, Device.company == company)
            .first()
        )
        return result

    def get_timeline(self, alert_id: str) -> list[AlertTimeline]:
        return (
            self.db.query(AlertTimeline)
            .filter(AlertTimeline.alert_id == alert_id)
            .order_by(AlertTimeline.timestamp.asc(), AlertTimeline.id.asc())
            .all()
        )
