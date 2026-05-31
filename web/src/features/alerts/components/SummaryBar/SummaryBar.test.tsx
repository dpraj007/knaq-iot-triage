import { render, screen, fireEvent } from "@testing-library/react";
import { SummaryBar } from "./SummaryBar";
import type { AlertListItem } from "@/features/alerts/types";

const makeAlert = (id: string, status: AlertListItem["status"]): AlertListItem => ({
  id,
  device_id: "ELV-001",
  device_name: "Elevator 1",
  device_location: "Building A",
  alert_type: "temperature",
  severity: "warning",
  title: "Test alert",
  status,
  timestamp_utc: Date.now(),
  timestamp_local: new Date().toISOString(),
  assigned_to: null,
  assignee_name: null,
  reading_value: null,
  threshold: null,
  reading_name: null,
});

const alerts: AlertListItem[] = [
  makeAlert("a1", "new"),
  makeAlert("a2", "new"),
  makeAlert("a3", "acknowledged"),
  makeAlert("a4", "resolved"),
];

describe("SummaryBar", () => {
  it("shows correct counts per status", () => {
    render(
      <SummaryBar alerts={alerts} selectedStatus={[]} onStatusClick={jest.fn()} />
    );
    expect(screen.getByTestId("summary-chip-new")).toHaveTextContent("New: 2");
    expect(screen.getByTestId("summary-chip-acknowledged")).toHaveTextContent("Acknowledged: 1");
    expect(screen.getByTestId("summary-chip-resolved")).toHaveTextContent("Resolved: 1");
    expect(screen.getByTestId("summary-chip-dismissed")).toHaveTextContent("Dismissed: 0");
  });

  it("calls onStatusClick when chip is clicked", () => {
    const onStatusClick = jest.fn();
    render(
      <SummaryBar alerts={alerts} selectedStatus={[]} onStatusClick={onStatusClick} />
    );
    fireEvent.click(screen.getByTestId("summary-chip-new"));
    expect(onStatusClick).toHaveBeenCalledWith("new");
  });
});
