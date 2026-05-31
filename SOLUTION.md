# SOLUTION.md — Knaq IoT Alert Triage & Resolution System

> **Instructions:** Sections marked `[PRE-FILLED]` are written from design decisions made before coding.
> Sections marked `[FILL AFTER CODING]` are to be completed once implementation is done.
> Sections marked `[FILL AS YOU GO]` should be updated incrementally during development.

---

## 1. Storage Choice and Schema Reasoning

`[PRE-FILLED]`

**Database chosen: SQLite (development) / PostgreSQL-compatible (production)**

SQLite requires zero reviewer setup — no database server to install or configure. The schema is fully dialect-neutral via SQLAlchemy 2.x, so switching to PostgreSQL is a single environment variable change (`DATABASE_URL`).

**Schema design — six tables:**

| Table | Purpose | Design rationale |
|---|---|---|
| `devices` | Device registry | Seeded from `devices.json`, immutable via API. Stores `reading_types` and `alert_thresholds` as JSON columns — queried at ingest, not normalised further since the shape varies by device type. |
| `sensor_readings` | Raw signal — one row per input per message | Append-only. `timestamp_utc` stored as `bigint` (epoch ms) not Python datetime — sidesteps SQLAlchemy naive/aware comparison issues. Indexed on `(device_id, timestamp_utc)` for range queries. |
| `alerts` | Ingested alert + triage state inline | Triage state stored inline (not a separate table) because an alert and its lifecycle are always accessed together. Separating them would require a join on every read with no practical benefit at this data volume. |
| `alert_timeline` | Ordered audit trail | Separate table so entries are append-only and queryable independently. Never updated, never deleted. |
| `recoveries` | Device-reported condition-normal events | Separate from alerts — recoveries are informational signals, not triage events. |
| `users` | Seeded team members with bearer tokens | Simple lookup table. Token is unique and indexed. |

**Why not a time-series database?**
The alert triage use case requires relational joins (alerts ↔ devices ↔ users ↔ timeline). A time-series DB optimises for write throughput on readings but cannot efficiently serve the triage query patterns. A relational DB handles both well at this scale.

---

## 2. Duplicate Detection Strategy

`[PRE-FILLED]`

The dataset has no message IDs. Duplicate detection uses composite keys:

| Message type | Dedup key |
|---|---|
| `reading` | `(device_id, timestamp_utc, reading_name)` |
| `alert` | `(device_id, timestamp_utc)` |
| `recovery` | `(device_id, timestamp_utc)` |

**Why epoch-millisecond timestamp as the tie-breaker:**
No two legitimate events from the same device should have identical millisecond timestamps for the same signal type. Millisecond precision makes accidental collision extremely unlikely for real sensor data. For the provided 3-day, 816-message dataset this strategy is sound.

**Duplicates are stored, not discarded.** Each duplicate row has `is_duplicate = true`. This preserves the raw data for debugging and audit purposes. All queries exclude `is_duplicate = true` rows by default.

**Ingest is idempotent.** Before inserting, the ingest service pre-loads all existing dedup keys into an in-memory set. If a key already exists, the insert is skipped. This means restarting the server never creates duplicate records.

---

## 3. Malformed Message Handling

`[PRE-FILLED]`

A message is considered malformed if it is missing any of: `device_id`, `message_type`, or `timestamp`. It is skipped (not stored) and logged as a warning with the raw message body for debugging.

A message with an unknown `device_id` (not in the `devices` table) is also skipped and logged separately.

A reading whose `input_name` is not in the device's `reading_types` is stored with a warning logged but is not discarded — the raw data is preserved.

The ingest pipeline is wrapped in per-message exception handling so a single bad record cannot crash the startup process.

---

## 4. Threshold-Breach Flagging

`[PRE-FILLED]`

Reading threshold breach is flagged on the `sensor_readings` row (`breaches_threshold = true`) when:
- `{reading_name}_high` threshold exists on the device AND `reading_value > threshold`, OR
- `{reading_name}_low` threshold exists on the device AND `reading_value < threshold`

Flagged readings are **not** used to create synthetic alert rows. The dataset already contains explicit `alert` message types from the device firmware for threshold breaches. Creating additional alerts from flagged readings would duplicate the triage queue and confuse operators.

The `breaches_threshold` flag is available in the readings API response so the frontend can visually mark outlier readings on a timeline or chart.

---

## 5. Status-Transition Enforcement — Location and Why

`[PRE-FILLED]`

**Location: `api/app/services/alert_service.py` — the `_enforce_transition()` private method.**

The transition rules are enforced exclusively in the service layer, not in the router (HTTP layer) and not in the database (constraint layer). This is deliberate:

- **Not in the router:** Routers are thin HTTP adapters. Business rules do not belong in HTTP handlers — they become untestable without HTTP scaffolding.
- **Not in the DB:** Database constraints cannot produce the descriptive 409 messages the assignment requires. Constraints also cannot encode the semantic difference between "this transition is invalid" and "this row doesn't exist."
- **In the service layer:** Services are testable in pure isolation (no HTTP, no DB). The `_enforce_transition()` method is a single location for all transition logic — adding bonus transitions (dismiss, reopen) requires editing one method.

Invalid transitions return `HTTP 409 Conflict` with a message that names the current status:
```
"Cannot resolve an alert with status 'new'. Alert must be acknowledged first."
```

---

## 6. Redux / RTK Query State Structure

`[PRE-FILLED]`

**Server state (RTK Query):**
All data that comes from the API lives in RTK Query's normalised cache. No duplication into Redux slices.
- `getAlerts(filters)` — alert list, provides tag `{ type: 'Alert', id: 'LIST' }`
- `getAlertById(id)` — single alert with timeline, provides tag `{ type: 'Alert', id }`
- `getDevices()` — device list for filter dropdown
- `getUsers()` — user list for Assign dialog
- All four mutations invalidate both `Alert(id)` and `Alert('LIST')` — ensures the queue summary bar counts and the detail timeline both refresh after every mutation.

**Client state (Redux slices):**
Only UI-only state that has no server representation lives in slices.
- `filtersSlice` — `severity[]`, `status[]`, `deviceId`, `searchQuery`, `sortBy`, `sortDir`
- Dialog open/close state lives in local component state (`useState`), not Redux — it is ephemeral and component-scoped.

**Why RTK Query and not SWR or React Query?**
The assignment mandates Redux Toolkit. RTK Query is the official server-state solution in that ecosystem and integrates natively with the Redux store for cache invalidation alongside client state slices.

---

## 7. Server vs. Client Truth for Alert State

`[PRE-FILLED]`

**The server is the single source of truth for all alert state.**

The frontend uses **pessimistic updates**: the UI does not advance state until the server confirms the mutation. If the server returns a 4xx, the UI stays in the pre-mutation state and surfaces the error message.

**Why not optimistic updates?**
This is an audit-trail system. An alert triage timeline must be accurate — showing a user an "Acknowledged" badge that the server subsequently rejected would corrupt the perceived audit trail. Accuracy is more important than the ~200ms of perceived latency saved by optimistic UI.

Optimistic updates are listed as a bonus item in the assignment. If time allows, they will be implemented with RTK Query's `onQueryStarted` + rollback on rejection.

---

## 8. Timezone Handling

`[PRE-FILLED]`

All timestamps are stored in the database as `bigint` (epoch milliseconds, UTC). No Python `datetime` objects are stored — this avoids SQLAlchemy's naive/aware comparison issues entirely.

Timezone conversion happens only at the I/O boundary:

- **Ingest (write):** `datetime.fromtimestamp(ts_ms / 1000, tz=ZoneInfo(device.timezone)).isoformat()` produces the `timestamp_local` string stored on each alert (e.g., `"2026-04-12T09:15:00-04:00"`).
- **Readings endpoint (read):** `start`/`end` query params are parsed as naive local datetimes and then localised to the device's IANA timezone using `zoneinfo.ZoneInfo`. Converted to UTC epoch ms for the DB query. Response `timestamp_local` values are serialised back to ISO 8601 with UTC offset.

DST fold handling: `zoneinfo` defaults to fold=0 (first wall-clock occurrence) for ambiguous times. This is documented as an accepted limitation — it affects only queries issued during the ~1-hour fall-back window.

---

## 9. Trade-offs Made Under the Time Cap

`[FILL AFTER CODING]`

*To be written after implementation. Cover:*
- *What was cut and why (e.g., pagination not implemented, only partial test coverage)*
- *Any shortcuts taken in the frontend (e.g., no optimistic updates)*
- *Any schema simplifications*
- *Any API features that are partially implemented*

---

## 10. What I Would Improve With Another Week

`[FILL AFTER CODING]`

*To be written after implementation. Suggested areas to cover:*
- *PostgreSQL migration with proper connection pooling*
- *Optimistic UI updates with correct rollback*
- *Full pagination on all list endpoints*
- *Signed JWT tokens instead of hardcoded bearer tokens*
- *Analytics screen with real ECharts implementation*
- *Bulk acknowledge/assign API endpoints*
- *WebSocket push for real-time alert updates (assignment mentions WebSockets for real-time)*
- *Anomaly detection on readings*
- *Proper structured logging with correlation IDs across requests*
- *End-to-end test with Playwright*

---

## 11. Additional Libraries Added and Why

`[FILL AS YOU GO]`

*Update this list each time you add a dependency not in the original spec.*

### Backend (`api/requirements.txt`)

| Library | Why added |
|---|---|
| `fastapi` | Web framework — required by stack choice |
| `uvicorn[standard]` | ASGI server for FastAPI |
| `sqlalchemy` | ORM — dialect-neutral, supports SQLite and PostgreSQL |
| `alembic` | Database migrations — production-safe, not `create_all()` |
| `pydantic[email]` | Data validation — native to FastAPI |
| `pydantic-settings` | Type-safe environment variable loading |
| `structlog` | Structured JSON logging with request correlation |
| `python-dateutil` | Robust date string parsing for `start`/`end` query params |
| *(add more as needed)* | |

### Backend (`api/requirements-dev.txt`)

| Library | Why added |
|---|---|
| `pytest` | Test runner |
| `httpx` | Async HTTP client for FastAPI `TestClient` |
| `pytest-cov` | Coverage reporting |
| `ruff` | Linting and formatting (replaces flake8 + isort + black) |
| `mypy` | Static type checking |
| *(add more as needed)* | |

### Frontend (`web/package.json`)

| Library | Why added |
|---|---|
| `@mui/material` + `@mui/lab` | UI components — required by assignment |
| `@emotion/react` + `@emotion/styled` | MUI peer dependencies |
| `@reduxjs/toolkit` | State management — required by assignment |
| `react-redux` | Redux bindings for React |
| `formik` | Form state management — required by assignment |
| `yup` | Schema validation for Formik — required by assignment |
| `dayjs` | Lightweight date formatting and relative time |
| `echarts` + `echarts-for-react` | Charts — required for analytics stretch screen |

### Frontend devDependencies

| Library | Why added |
|---|---|
| `msw` | API mocking for Jest tests — **test environment only, never production** |
| `@testing-library/react` | Component testing utilities |
| `@testing-library/jest-dom` | Custom Jest matchers for DOM assertions |
| `@testing-library/user-event` | Realistic user interaction simulation |
| *(add more as needed)* | |

---

## 12. AI Tool Disclosure

`[PRE-FILLED — update if usage changes during coding]`

**Tools used:** Claude Code (Anthropic) via the Claude Code CLI and VSCode extension.

**How it was used:**

- **Planning and architecture:** Claude Code was used to analyse the assignment document and data files, design the layered backend architecture (router → service → repository → model), define the database schema, plan the RTK Query cache tag strategy, and identify correctness risks (timezone handling, duplicate detection, cross-tenant scoping, status transition edge cases).

- **Plan document generation:** The detailed implementation plan (`docs/plans/2026-05-30-001-feat-knaq-iot-triage-system-plan.md`) was generated with the `compound-engineering:ce-plan` skill and then reviewed and strengthened by a confidence-check sub-agent that identified 8 specific correctness gaps (timezone DST fold, TOCTOU scoping vulnerability, re-acknowledge guard, RTK Query cache invalidation, etc.).

- **SOLUTION.md skeleton:** This file was generated as a pre-coding skeleton to commit design decisions upfront rather than rationalise them after the fact.

- **Code implementation:** Claude Code was used to write the actual implementation code under human direction and review. All architectural decisions were made by the developer; Claude Code implemented those decisions.

The evaluators explicitly stated that AI tool usage is expected and this disclosure is not a deduction.

---

## 13. Setup and Verification

`[FILL AFTER CODING]`

*To be written after implementation. Should exactly mirror README.md. Verify that a fresh clone runs with exactly these steps:*

```bash
# 1. Clone
git clone https://github.com/raunak-choudhary/knaq-iot-triage.git
cd knaq-iot-triage

# 2. Backend setup
cd api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env if needed (defaults work out of the box for SQLite)
alembic upgrade head
python scripts/seed_users.py
uvicorn app.main:app --reload &

# 3. Frontend setup
cd ../web
npm install
cp .env.example .env.local
# Edit .env.local: set NEXT_PUBLIC_AUTH_TOKEN=token-alice-brookfield
npm run dev &

# 4. Verify
curl http://localhost:8000/health
# Open http://localhost:3000
```

---

## 14. Assumptions Made

`[FILL AS YOU GO]`

*Document any ambiguities from the assignment and the assumption you chose. Add to this list during implementation.*

| Ambiguity | Assumption Made |
|---|---|
| Alert `title` field not in raw data | Derived at ingest from `alert_type` + `device.name`: `f"{alert_type.replace('_', ' ').title()} on {device.name}"` |
| Should recoveries auto-close matched alerts? | No. Recovery is an informational signal from the device. Human triage is always required. |
| DST fold for `start`/`end` params | `zoneinfo` fold=0 (first wall-clock occurrence). Affects only queries issued in the ~1-hour fall-back window. |
| `assign` allowed on resolved alerts? | No. `assign` is blocked on terminal statuses (`resolved`, `dismissed`). The assignment says "any non-terminal status." |
| What constitutes a duplicate message? | Same `(device_id, timestamp_utc)` for alerts/recoveries; same `(device_id, timestamp_utc, reading_name)` for readings. |
| *(add more as they arise)* | |
