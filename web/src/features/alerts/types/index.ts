export type Severity = "critical" | "warning" | "info";
export type AlertStatus = "new" | "acknowledged" | "resolved" | "dismissed";

export interface AlertListItem {
  id: string;
  device_id: string;
  device_name: string;
  device_location: string;
  alert_type: string;
  severity: Severity;
  title: string;
  status: AlertStatus;
  timestamp_utc: number;
  timestamp_local: string;
  assigned_to: string | null;
  assignee_name: string | null;
  reading_value: number | null;
  threshold: number | null;
  reading_name: string | null;
}

export interface TimelineEntry {
  id: number;
  timestamp: number;
  action: string;
  user_name: string | null;
  details: string | null;
  note: string | null;
}

export interface Alert extends AlertListItem {
  acknowledged_at: number | null;
  resolved_at: number | null;
  resolution_type: string | null;
  resolution_root_cause: string | null;
  resolution_action_taken: string | null;
  resolution_preventive_measures: string | null;
  resolution_time_spent_minutes: number | null;
  timeline: TimelineEntry[];
}

export type AlertResponse = Alert;

export interface Device {
  device_id: string;
  type: string;
  company: string;
  name: string;
  location: string;
  timezone: string;
  floor_count: number | null;
  installed_date: string;
  reading_types: string[];
  alert_thresholds: Record<string, number>;
}

export interface Reading {
  id: number;
  device_id: string;
  timestamp_utc: number;
  timestamp_local: string;
  reading_name: string;
  reading_value: number;
  breaches_threshold: boolean;
}

export interface User {
  id: string;
  name: string;
  role: string;
  company: string;
}
