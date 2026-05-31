from pydantic import BaseModel, ConfigDict


class TimelineEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    timestamp: int
    action: str
    user_name: str | None
    details: str | None
    note: str | None


class AlertListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    device_id: str
    device_name: str
    device_location: str
    alert_type: str
    severity: str
    title: str
    status: str
    timestamp_utc: int
    timestamp_local: str
    assigned_to: str | None
    assignee_name: str | None
    reading_value: float | None
    threshold: float | None
    reading_name: str | None


class AlertResponse(AlertListItem):
    acknowledged_at: int | None
    resolved_at: int | None
    resolution_type: str | None
    resolution_root_cause: str | None
    resolution_action_taken: str | None
    resolution_preventive_measures: str | None
    resolution_time_spent_minutes: int | None
    timeline: list[TimelineEntry]


class AcknowledgeRequest(BaseModel):
    pass


class AssignRequest(BaseModel):
    assignee_id: str
    note: str | None = None


class ResolveRequest(BaseModel):
    resolution_type: str
    root_cause: str
    action_taken: str
    preventive_measures: str | None = None
    time_spent_minutes: int | None = None


class NoteRequest(BaseModel):
    note: str


class DismissRequest(BaseModel):
    note: str | None = None
