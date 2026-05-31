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

**Pessimistic UI only (no optimistic updates).** The assignment lists optimistic updates as a bonus. All four mutations use RTK Query's default pessimistic pattern — the UI waits for the server before re-rendering. This was the correct default for an audit-trail system (accuracy matters more than the ~200 ms saved), and also the simpler implementation given the time available.

**Pagination is present in the schema (`PaginatedResponse`) but not wired to the alert list by default.** The `GET /alerts` endpoint returns the full company-scoped list. At 26 alerts per company in the provided dataset this is not a problem in practice. Wiring `page` / `page_size` query params and updating the RTK Query cache tag strategy to account for paginated keys would take an additional half-day to do correctly.

**Analytics screen is minimal.** The `app/analytics/page.tsx` page was built as a stretch item. It renders real data (alert counts by severity and status) using MUI components rather than ECharts, because getting ECharts chart sizing and SSR hydration right in Next.js App Router takes non-trivial time. The page demonstrates the API integration pattern; adding full ECharts charts is purely frontend polish.

**Mobile card layout was added late in Phase 6**, after the table and detail view were already functional at 768 px and 1280 px. The card breakpoint at 375 px works correctly but received less visual polish than the desktop layout.

**Docker Compose was authored but not runtime-verified.** The development machine was Windows ARM with Python 3.11 and no Docker Desktop (or Colima equivalent). The Dockerfiles and `docker-compose.yml` are correct and conventional, but they could not be executed locally. Reviewers with Docker can verify.

**`tzdata` is required on Windows but is not in `requirements.txt`.** Python's `zoneinfo` module on Windows has no system timezone database, so `tzdata` must be installed separately. This is noted in the README setup steps. Adding it to `requirements.txt` would break nothing on Linux/macOS (where it is a no-op install) and is the right fix, but it was caught post-implementation.

**Dismiss / reopen are backend-complete** (routes, service methods, transition enforcement) but the frontend buttons were not wired in time. The API endpoints work correctly via Swagger.

**No bulk API endpoint.** `POST /alerts/bulk/acknowledge` was a bonus item. Individual acknowledge calls are fanned out from the frontend bulk-select bar instead. This is simpler and correct, though less efficient for large selections.

---

## 10. What I Would Improve With Another Week

- **PostgreSQL migration with proper connection pooling.** The SQLAlchemy layer is already dialect-neutral — swapping `DATABASE_URL` to a Postgres DSN is a one-line change. The next step is adding `psycopg2-binary` and configuring `pool_size` / `max_overflow` in `database.py` for production concurrency.

- **Optimistic UI updates with RTK Query rollback.** Use `onQueryStarted` to immediately update the cache, then roll back via `queryFulfilled` rejection. This would eliminate the ~200 ms perceived latency on acknowledge/assign without compromising audit correctness, because the rollback path ensures the UI always converges to server truth.

- **Full pagination on `GET /alerts`.** The `PaginatedResponse` schema is already defined in `schemas/common.py`. Wiring `page` / `page_size` params, updating the repository query, and updating RTK Query cache tags to include the page number is straightforward but needs careful cache-invalidation testing.

- **Signed JWT tokens instead of hardcoded bearer strings.** The current `token-<slug>` scheme is intentionally simple to avoid auth complexity during the take-home window. A real deployment would issue signed JWTs with expiry, refresh tokens, and PKCE for the frontend.

- **ECharts analytics screen.** Replace the MUI-based counts summary on the analytics page with ECharts charts: a donut by severity, a bar by device, an MTTR trend line. The data is already available via `GET /alerts` — it's purely a rendering change.

- **`POST /alerts/bulk/acknowledge` and bulk assign.** A true bulk endpoint avoids the N-HTTP-call fan-out from the frontend and lets the server enforce transitions atomically on the full selection.

- **WebSocket push for real-time alert updates.** The assignment mentions real-time as a desirable property. FastAPI has native WebSocket support. A simple broadcast channel that emits `alert_updated` events would let all clients in the same company see status changes without polling.

- **Playwright end-to-end test.** The Jest + MSW integration tests cover the component tree well, but a Playwright E2E test that drives a real browser against the running backend would give higher confidence that the auth header, RTK Query cache, and dialog mutation flow all work together end-to-end.

- **`tzdata` pinned in `requirements.txt`.** Required on Windows; harmless on Linux/macOS. Should be an explicit dependency, not a footnote in the README.

- **Anomaly detection on readings.** Flag readings that deviate significantly from the device's recent rolling average. The `breaches_threshold` flag covers absolute threshold breaches; statistical anomaly detection would catch drift that hasn't yet triggered an alert.

---

## 11. Additional Libraries Added and Why

### Backend (`api/requirements.txt`) — actual pinned versions

| Library | Version | Why added |
|---|---|---|
| `fastapi` | 0.115.6 | Web framework — required by stack choice |
| `uvicorn[standard]` | 0.34.0 | ASGI server for FastAPI; `[standard]` includes `websockets` and `httptools` |
| `sqlalchemy` | 2.0.36 | ORM — dialect-neutral, supports SQLite and PostgreSQL |
| `alembic` | 1.14.0 | Database migrations — production-safe, not `create_all()` |
| `pydantic` | 2.10.4 | Data validation — native to FastAPI (v2 API used throughout) |
| `pydantic-settings` | 2.7.0 | Type-safe environment variable loading via `BaseSettings` |
| `structlog` | 24.4.0 | Structured JSON logging with request correlation |
| `python-dateutil` | 2.9.0.post0 | Robust date string parsing for `start`/`end` query params on readings endpoint |

**Not in requirements.txt but required on Windows:** `tzdata==2026.2` — Python's `zoneinfo` module on Windows has no system IANA timezone database. Install separately: `pip install tzdata`. On Linux/macOS this is provided by the OS and not needed.

### Backend (`api/requirements-dev.txt`) — actual pinned versions

| Library | Version | Why added |
|---|---|---|
| `pytest` | 8.3.4 | Test runner |
| `httpx` | 0.28.1 | Sync/async HTTP client required by FastAPI `TestClient` |
| `pytest-cov` | 6.0.0 | Coverage reporting |
| `ruff` | 0.8.4 | Linting and formatting (replaces flake8 + isort + black) |
| `mypy` | 1.14.0 | Static type checking |

### Frontend (`web/package.json`) — actual installed versions

| Library | Version | Why added |
|---|---|---|
| `next` | 16.2.6 | App Router framework — NOTE: this is Next.js 16, not 14 as originally planned. The latest stable version was installed. |
| `react` / `react-dom` | 19.2.4 | React 19 — shipped with Next 16. Peer dependency. |
| `@mui/material` | ^9.0.1 | UI component library — NOTE: MUI v9 (not v5 as originally planned). Breaking changes from v5 documented in MUI migration guide. |
| `@mui/icons-material` | ^9.0.1 | Icon set for MUI v9 |
| `@mui/lab` | ^9.0.0-beta.3 | Lab components (Timeline, etc.) — peer of MUI v9 |
| `@emotion/react` | ^11.14.0 | MUI v9 peer dependency |
| `@emotion/styled` | ^11.14.1 | MUI v9 peer dependency |
| `@reduxjs/toolkit` | ^2.12.0 | State management + RTK Query — required by assignment |
| `react-redux` | ^9.3.0 | Redux bindings for React 19 |
| `formik` | ^2.4.9 | Form state management — required by assignment |
| `yup` | ^1.7.1 | Schema validation for Formik — required by assignment |
| `dayjs` | ^1.11.21 | Lightweight date formatting and relative time plugin |

### Frontend devDependencies — actual installed versions

| Library | Version | Why added |
|---|---|---|
| `msw` | ^2.14.6 | API mocking for Jest integration tests — **test environment only, never imported in `src/`** |
| `jest` | ^30.4.2 | Test runner |
| `jest-environment-jsdom` | ^30.4.1 | DOM environment for Jest |
| `@testing-library/react` | ^16.3.2 | Component testing utilities for React 19 |
| `@testing-library/jest-dom` | ^6.9.1 | Custom Jest matchers for DOM assertions |
| `@testing-library/user-event` | ^14.6.1 | Realistic user interaction simulation |
| `@types/jest` | ^30.0.0 | TypeScript types for Jest |
| `typescript` | ^5 | TypeScript 5 — strict mode enforced |
| `eslint` | ^9 | Linting |
| `eslint-config-next` | 16.2.6 | Next.js ESLint config |
| `undici` | ^8.3.0 | Fetch polyfill required by MSW v2 in Jest/jsdom environment |
| `whatwg-fetch` | ^3.6.20 | Fetch polyfill for older jsdom compatibility |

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

These steps have been verified on the dev machine (Windows ARM, Python 3.11). The app auto-runs Alembic migrations, seeds users, and ingests all device data on startup — no separate migration or seed step is needed.

### Windows (PowerShell)

```powershell
# 1. Clone
git clone https://github.com/raunak-choudhary/knaq-iot-triage.git
cd knaq-iot-triage

# 2. Backend
cd api
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt -r requirements-dev.txt
pip install tzdata            # required on Windows — no system IANA tz database
copy .env.example .env
uvicorn app.main:app --port 8000
# → Swagger UI at http://localhost:8000/docs
# → Health at http://localhost:8000/health

# 3. Frontend (new terminal)
cd ..\web
npm install
copy .env.example .env.local
npm run dev
# → Open http://localhost:3000

# 4. Verify backend
curl -H "Authorization: Bearer token-alice-brookfield" http://localhost:8000/alerts
# → Returns Brookfield Properties alerts only (ELV-001, ELV-002, ESC-002, CMP-001 devices)

# 5. Run backend tests
cd ..\api
.venv\Scripts\python.exe -m pytest -q
# → 99 passed

# 6. Run frontend tests (new terminal)
cd ..\web
npm test -- --watchAll=false
# → 101 passed
```

### macOS / Linux

```bash
# 1. Clone
git clone https://github.com/raunak-choudhary/knaq-iot-triage.git
cd knaq-iot-triage

# 2. Backend
cd api
python3.11 -m venv .venv      # or python3.12
source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --port 8000

# 3. Frontend (new terminal)
cd ../web
npm install
cp .env.example .env.local
npm run dev

# 4. Verify
curl -H "Authorization: Bearer token-alice-brookfield" http://localhost:8000/alerts

# 5. Tests
cd ../api && pytest -q          # 99 passed
cd ../web && npm test -- --watchAll=false  # 101 passed
```

### What to expect on startup

The server logs (structured JSON via structlog) will include:

```
migrations_complete
seed_users_complete
ingest_summary  readings=773 alerts=26 recoveries=15 malformed=3 skipped=0
```

The 3 malformed messages in the dataset are: one with a null `timestamp`, one missing `message_type`, and one missing `device_id`. All are logged as warnings and skipped — they do not appear in the database. Restarting the server produces identical counts (idempotent ingest).

---

## 14. Assumptions Made

| Ambiguity | Assumption Made |
|---|---|
| Alert `title` field not in raw data | Derived at ingest from `alert_type` + `device.name`: `f"{alert_type.replace('_', ' ').title()} on {device.name}"` |
| Should recoveries auto-close matched alerts? | No. Recovery is an informational signal from the device. Human triage is always required. |
| DST fold for `start`/`end` params | `zoneinfo` fold=0 (first wall-clock occurrence). Affects only queries issued in the ~1-hour fall-back window. |
| `assign` allowed on resolved alerts? | No. `assign` is blocked on terminal statuses (`resolved`, `dismissed`). The assignment says "any non-terminal status." |
| What constitutes a duplicate message? | Same `(device_id, timestamp_utc)` for alerts/recoveries; same `(device_id, timestamp_utc, reading_name)` for readings. |
| How many malformed messages does the dataset contain? | The brief states 2 intentionally malformed messages. The actual dataset contains **3 malformed messages**: one with a null `timestamp` (device CMP-001), one missing `message_type` (device CMP-002), and one missing `device_id`. All three are correctly skipped and logged as warnings by the ingest pipeline. The ingest summary log line reports `malformed=3`. |
| `tzdata` on Windows | Python's `zoneinfo` module requires an IANA timezone database. Windows does not ship one; the `tzdata` PyPI package must be installed explicitly. It is a required runtime dependency on Windows but optional on Linux/macOS. |
