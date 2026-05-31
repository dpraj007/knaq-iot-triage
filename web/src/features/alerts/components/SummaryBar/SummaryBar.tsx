"use client";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import type { AlertListItem, AlertStatus } from "@/features/alerts/types";
import { STATUS_COLOR, STATUS_LABEL } from "@/constants/alertStatus";

interface SummaryBarProps {
  alerts: AlertListItem[];
  selectedStatus: string[];
  onStatusClick: (status: AlertStatus) => void;
}

const STATUSES: AlertStatus[] = ["new", "acknowledged", "resolved", "dismissed"];

export function SummaryBar({ alerts, selectedStatus, onStatusClick }: SummaryBarProps) {
  const counts = STATUSES.reduce<Record<AlertStatus, number>>(
    (acc, s) => {
      acc[s] = alerts.filter((a) => a.status === s).length;
      return acc;
    },
    { new: 0, acknowledged: 0, resolved: 0, dismissed: 0 }
  );

  return (
    <Box
      sx={{
        display: "flex",
        gap: 1.5,
        flexWrap: "wrap",
        alignItems: "center",
        py: 1,
      }}
      data-testid="summary-bar"
    >
      <Typography variant="body2" color="text.secondary" sx={{ mr: 1 }}>
        Totals:
      </Typography>
      {STATUSES.map((status) => (
        <Chip
          key={status}
          label={`${STATUS_LABEL[status]}: ${counts[status]}`}
          color={STATUS_COLOR[status]}
          variant={selectedStatus.includes(status) ? "filled" : "outlined"}
          onClick={() => onStatusClick(status)}
          clickable
          size="small"
          data-testid={`summary-chip-${status}`}
        />
      ))}
    </Box>
  );
}
