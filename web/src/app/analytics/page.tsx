import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";

export default function AnalyticsPage() {
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" sx={{ fontWeight: 700 }} gutterBottom>
        Analytics
      </Typography>
      <Paper sx={{ p: 4, textAlign: "center" }}>
        <Typography variant="h6" color="text.secondary">
          Analytics dashboard coming soon
        </Typography>
        <Typography variant="body2" color="text.disabled" sx={{ mt: 1 }}>
          Alert trends, MTTR, and device performance metrics will appear here.
        </Typography>
      </Paper>
    </Box>
  );
}
