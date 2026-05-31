# knaq-iot-triage — Project CLAUDE.md

> Project-specific rules, architecture, and phases.
> Inherits all non-negotiable rules from ~/Data/Projects/CLAUDE.md.

---

## Project Overview

**Knaq IoT Alert Triage & Resolution System**

A production-grade, full-stack IoT alert triage application built to MNC engineering standards. Two services in one repo:

1. **Backend (`/api`)** — FastAPI + SQLAlchemy + SQLite (dev) / PostgreSQL (prod). Ingests 816 raw device messages, validates, deduplicates, and stores structured readings + alerts. REST API with multi-tenant company scoping, bearer-token auth, timezone-aware readings, and server-enforced status transitions with full audit timelines.
2. **Frontend (`/web`)** — Next.js 14 App Router + TypeScript strict + MUI v5 + Redux Toolkit + RTK Query. Alert Queue, Alert Detail, Resolve Dialog, Assign Dialog — all wired to the live API with no mock data.

**Companies:** Brookfield Properties · Hines · Mitsui Fudosan
**Devices:** 10 (ELV-001–004, ESC-001–002, CMP-001–004), 5 IANA timezones
**Data:** 816 messages (774 readings, 26 alerts, 15 recoveries, 2 malformed)

---

## Repository Layout (Production-Grade)

```
knaq-iot-triage/
│
├── api/                                  # FastAPI backend
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                       # App factory + lifespan (ingest on startup)
│   │   ├── config.py                     # Pydantic Settings — all env vars
│   │   ├── database.py                   # engine, SessionLocal, Base, get_db
│   │   ├── exceptions.py                 # Custom exception hierarchy
│   │   │
│   │   ├── middleware/
│   │   │   ├── __init__.py
│   │   │   ├── request_id.py             # Inject X-Request-ID header
│   │   │   └── logging.py                # Structured JSON request logging
│   │   │
│   │   ├── models/                       # SQLAlchemy ORM models (one file per table)
│   │   │   ├── __init__.py               # Re-exports all models
│   │   │   ├── device.py
│   │   │   ├── alert.py
│   │   │   ├── alert_timeline.py
│   │   │   ├── sensor_reading.py
│   │   │   ├── recovery.py
│   │   │   └── user.py
│   │   │
│   │   ├── schemas/                      # Pydantic v2 request/response models
│   │   │   ├── __init__.py
│   │   │   ├── alert.py                  # AlertResponse, AlertListItem, mutation bodies
│   │   │   ├── device.py                 # DeviceResponse, ReadingResponse
│   │   │   ├── user.py                   # UserResponse
│   │   │   └── common.py                 # PaginatedResponse, ErrorResponse, HealthResponse
│   │   │
│   │   ├── repositories/                 # Data access layer (DB queries only, no logic)
│   │   │   ├── __init__.py
│   │   │   ├── base.py                   # BaseRepository: get_by_id, list, exists
│   │   │   ├── alert_repository.py       # list_by_company, get_by_id_and_company
│   │   │   ├── device_repository.py
│   │   │   └── user_repository.py
│   │   │
│   │   ├── services/                     # Business logic layer (orchestrates repos)
│   │   │   ├── __init__.py
│   │   │   ├── alert_service.py          # acknowledge, assign, resolve, notes, transitions
│   │   │   ├── ingest_service.py         # full ingest pipeline
│   │   │   └── auth_service.py           # token → user resolution
│   │   │
│   │   ├── routers/                      # HTTP layer (thin — delegates to services)
│   │   │   ├── __init__.py
│   │   │   ├── alerts.py
│   │   │   ├── devices.py
│   │   │   └── users.py
│   │   │
│   │   └── dependencies/
│   │       ├── __init__.py
│   │       └── auth.py                   # get_current_user FastAPI dependency
│   │
│   ├── alembic/                          # DB migrations (production-safe)
│   │   ├── versions/
│   │   │   └── 0001_initial_schema.py
│   │   ├── env.py
│   │   └── alembic.ini
│   │
│   ├── scripts/
│   │   └── seed_users.py                 # Idempotent user seeding
│   │
│   ├── tests/
│   │   ├── __init__.py
│   │   ├── conftest.py                   # Fixtures: test_db, test_client, seeded users, factories
│   │   │
│   │   ├── factories/                    # Test data factories (plain functions, not factory_boy)
│   │   │   ├── __init__.py
│   │   │   ├── alert_factory.py          # make_alert(status="new", device_id="CMP-001", ...)
│   │   │   ├── device_factory.py
│   │   │   └── user_factory.py
│   │   │
│   │   ├── unit/                         # Isolated tests — mock repos/db, pure logic
│   │   │   ├── __init__.py
│   │   │   ├── test_transition_rules.py  # enforce_transition() state machine exhaustive tests
│   │   │   ├── test_timezone_utils.py    # epoch↔local time conversion, DST edge cases
│   │   │   ├── test_ingest_service.py    # parse/validate/dedup logic, malformed handling
│   │   │   └── test_alert_service.py     # acknowledge/assign/resolve/notes business logic
│   │   │
│   │   └── integration/                  # Full HTTP cycle — real in-memory SQLite test DB
│   │       ├── __init__.py
│   │       ├── test_health.py
│   │       ├── test_auth.py              # 401 paths, token resolution
│   │       ├── test_alerts_read.py       # GET /alerts, GET /alerts/:id, filters, scoping
│   │       ├── test_alerts_mutations.py  # acknowledge, assign, resolve, notes, 409s
│   │       ├── test_devices_api.py       # GET /devices, readings with timezone
│   │       └── test_ingest.py            # Full ingest with provided data, idempotency
│   │
│   ├── pyproject.toml                    # ruff, mypy, pytest config unified
│   ├── requirements.txt                  # Runtime deps (pinned)
│   ├── requirements-dev.txt              # Test/lint deps (pinned)
│   └── .env.example
│
├── web/                                  # Next.js 14 frontend
│   ├── src/
│   │   ├── app/                          # Next.js App Router
│   │   │   ├── alerts/
│   │   │   │   └── page.tsx              # Alert Queue
│   │   │   ├── alerts/
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx          # Alert Detail
│   │   │   ├── analytics/
│   │   │   │   └── page.tsx              # Stretch: analytics
│   │   │   ├── layout.tsx                # Root layout
│   │   │   ├── providers.tsx             # MuiProvider + ReduxProvider (client)
│   │   │   ├── error.tsx                 # Next.js error boundary
│   │   │   └── not-found.tsx             # 404 page
│   │   │
│   │   ├── features/
│   │   │   └── alerts/
│   │   │       ├── api/
│   │   │       │   └── alertsApi.ts      # RTK Query endpoints + cache tags
│   │   │       │
│   │   │       ├── components/           # Folder-per-component (barrel export pattern)
│   │   │       │   ├── AlertTable/
│   │   │       │   │   ├── AlertTable.tsx
│   │   │       │   │   ├── AlertTable.test.tsx
│   │   │       │   │   └── index.ts
│   │   │       │   ├── SummaryBar/
│   │   │       │   │   ├── SummaryBar.tsx
│   │   │       │   │   ├── SummaryBar.test.tsx
│   │   │       │   │   └── index.ts
│   │   │       │   ├── AlertTimeline/
│   │   │       │   │   ├── AlertTimeline.tsx
│   │   │       │   │   ├── AlertTimeline.test.tsx
│   │   │       │   │   └── index.ts
│   │   │       │   ├── AddNoteForm/
│   │   │       │   │   ├── AddNoteForm.tsx
│   │   │       │   │   ├── AddNoteForm.test.tsx
│   │   │       │   │   └── index.ts
│   │   │       │   ├── ResolveDialog/
│   │   │       │   │   ├── ResolveDialog.tsx
│   │   │       │   │   ├── ResolveDialog.test.tsx
│   │   │       │   │   └── index.ts
│   │   │       │   └── AssignDialog/
│   │   │       │       ├── AssignDialog.tsx
│   │   │       │       ├── AssignDialog.test.tsx
│   │   │       │       └── index.ts
│   │   │       │
│   │   │       ├── hooks/
│   │   │       │   ├── useAlertActions.ts
│   │   │       │   └── useAlertActions.test.ts
│   │   │       │
│   │   │       ├── slices/
│   │   │       │   ├── filtersSlice.ts
│   │   │       │   └── filtersSlice.test.ts
│   │   │       │
│   │   │       └── types/
│   │   │           └── index.ts          # Alert, Device, User, Severity, AlertStatus types
│   │   │
│   │   ├── components/
│   │   │   ├── ui/                       # Atomic, reusable UI primitives
│   │   │   │   ├── SeverityChip/
│   │   │   │   │   ├── SeverityChip.tsx
│   │   │   │   │   ├── SeverityChip.test.tsx
│   │   │   │   │   └── index.ts
│   │   │   │   ├── StatusBadge/
│   │   │   │   │   ├── StatusBadge.tsx
│   │   │   │   │   ├── StatusBadge.test.tsx
│   │   │   │   │   └── index.ts
│   │   │   │   ├── LoadingSkeleton/
│   │   │   │   │   ├── LoadingSkeleton.tsx
│   │   │   │   │   └── index.ts
│   │   │   │   ├── EmptyState/
│   │   │   │   │   ├── EmptyState.tsx
│   │   │   │   │   ├── EmptyState.test.tsx
│   │   │   │   │   └── index.ts
│   │   │   │   └── ErrorState/
│   │   │   │       ├── ErrorState.tsx
│   │   │   │       ├── ErrorState.test.tsx
│   │   │   │       └── index.ts
│   │   │   │
│   │   │   └── layout/
│   │   │       ├── AppBar/
│   │   │       │   ├── AppBar.tsx        # Top nav + theme toggle
│   │   │       │   └── index.ts
│   │   │       └── ThemeToggle/
│   │   │           ├── ThemeToggle.tsx
│   │   │           └── index.ts
│   │   │
│   │   ├── constants/
│   │   │   ├── routes.ts                 # ROUTES.alerts, ROUTES.alertDetail(id)
│   │   │   ├── severity.ts               # severityColor, severityLabel maps
│   │   │   └── alertStatus.ts            # statusColor, statusLabel maps
│   │   │
│   │   ├── utils/
│   │   │   ├── formatters.ts             # formatRelativeTime, formatLocalDate
│   │   │   ├── formatters.test.ts
│   │   │   ├── errorHelpers.ts           # extractApiError(error) → string
│   │   │   └── errorHelpers.test.ts
│   │   │
│   │   └── lib/
│   │       ├── store/
│   │       │   └── index.ts              # configureStore with RTK Query middleware
│   │       ├── theme/
│   │       │   └── index.ts              # createTheme with Knaq brand colors
│   │       └── auth/
│   │           └── index.ts              # prepareHeaders token injection
│   │
│   ├── __tests__/                        # Page-level integration tests (with MSW)
│   │   ├── setup.ts                      # RTL setup, MSW server start/stop
│   │   ├── handlers/
│   │   │   ├── alertHandlers.ts          # MSW handlers for /alerts endpoints
│   │   │   ├── deviceHandlers.ts
│   │   │   └── userHandlers.ts
│   │   ├── alerts.page.test.tsx          # Alert Queue full page integration
│   │   └── alertDetail.page.test.tsx     # Alert Detail full page integration
│   │
│   ├── jest.config.ts                    # Jest + SWC config
│   ├── jest.setup.ts                     # @testing-library/jest-dom imports
│   ├── next.config.ts
│   ├── tsconfig.json                     # strict: true, noImplicitAny: true
│   ├── .eslintrc.json
│   ├── .prettierrc
│   ├── package.json
│   └── .env.example
│
├── data/
│   ├── devices.json                      # Provided — 10 devices
│   └── sensor_messages.json             # Provided — 816 messages
│
├── Makefile                              # Standardized dev commands (see below)
├── docker-compose.yml                    # Bonus: one-command bring-up (Colima CLI, no Docker Desktop)
├── .gitignore
├── CLAUDE.md                             # This file
├── README.md
└── SOLUTION.md
```

---

## Architecture: Layered Backend

Routes are thin. Business logic lives in services. DB queries live in repositories.

```
HTTP Request
    ↓
Router (routers/)       — validate HTTP shape, call service, return response
    ↓
Service (services/)     — business logic, orchestration, state machine, timeline
    ↓
Repository (repositories/) — DB queries only, no logic, returns ORM models
    ↓
Model (models/)         — SQLAlchemy ORM definitions
    ↓
Database (SQLite / PostgreSQL)
```

**Why this matters:**
- Services are testable in isolation (unit tests mock the repository)
- Repositories are testable independently (unit tests mock the session)
- Routes contain zero business logic — trivially thin

---

## Tech Stack

### Backend
| Concern | Choice | Notes |
|---|---|---|
| Language | Python 3.12 | |
| Framework | FastAPI 0.115+ | Async, auto-docs, Pydantic native |
| Database | SQLite (dev) / PostgreSQL (prod) | One env var swap |
| ORM | SQLAlchemy 2.x | Dialect-neutral |
| Migrations | Alembic | Production-safe, not `create_all()` |
| Validation | Pydantic v2 | |
| Config | `pydantic-settings` | Type-safe env var loading |
| Linting | `ruff` | Replaces flake8 + isort + black |
| Type checking | `mypy` | Strict mode |
| Testing | `pytest` + `httpx` + `pytest-cov` | |
| Logging | `structlog` | Structured JSON logs |

### Frontend
| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 14 (App Router) | |
| Language | TypeScript 5 strict | `noImplicitAny: true` |
| UI Library | MUI v5 | |
| State | Redux Toolkit 2.x + RTK Query | |
| Forms | Formik + Yup | |
| Testing | Jest + React Testing Library | |
| API Mocking (tests only) | MSW v2 | **ONLY in `__tests__/` — never imported in `src/`. Production app always makes real HTTP calls.** |
| Linting | ESLint (next/core-web-vitals) | |
| Formatting | Prettier | |
| Date utils | `dayjs` + relativeTime plugin | |

### Brand Colors (Knaq)
```css
Primary:   #EFC01A  /* gold */
Secondary: #4B8189  /* teal */
Error:     #F44336
Warning:   #FFA726
Info:      #29B6F6
Success:   #66BB6A
```

---

## Environment Variables

### `api/.env`
```
DATABASE_URL=sqlite:///./knaq.db
CORS_ORIGINS=http://localhost:3000
LOG_LEVEL=INFO
```

### `web/.env.local`
```
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_AUTH_TOKEN=token-alice-brookfield
```

Both `.env.example` files committed with empty values. Real keys never committed.

---

## Seeded Users

Six users across three companies. Bearer token format: `token-<slug>`.

| Token | Name | Role | Company |
|---|---|---|---|
| `token-alice-brookfield` | Alice Chen | Building Manager | Brookfield Properties |
| `token-bob-brookfield` | Bob Martinez | Technician | Brookfield Properties |
| `token-carol-hines` | Carol Kim | Building Manager | Hines |
| `token-dave-hines` | Dave Okafor | Technician | Hines |
| `token-eve-mitsui` | Eve Tanaka | Building Manager | Mitsui Fudosan |
| `token-frank-mitsui` | Frank Sato | Technician | Mitsui Fudosan |

**Default frontend user:** `token-alice-brookfield` → sees ELV-001, ELV-002, ESC-002, CMP-001

---

## Data Model

### `devices`
Seeded from `devices.json` at startup. Immutable via API.
```
device_id (PK), type, company, name, location, timezone,
floor_count (nullable), installed_date, reading_types (JSON), alert_thresholds (JSON)
```

### `sensor_readings`
Append-only. One row per input per message timestamp.
```
id (int PK), device_id (FK), timestamp_utc (bigint ms), reading_name,
reading_value (float), breaches_threshold (bool), is_duplicate (bool), raw_json (JSON)

INDEX: (device_id, timestamp_utc) — range query performance
```

### `alerts`
Triage state stored inline (alert + lifecycle always co-located).
```
id (UUID PK), device_id (FK), alert_type, severity, title,
threshold (nullable), reading_value (nullable), reading_name (nullable),
timestamp_utc (bigint ms), timestamp_local (str ISO-8601 with offset),

-- triage state
status (new|acknowledged|resolved|dismissed), assigned_to (FK → users.id, nullable),
acknowledged_at (bigint ms, nullable), resolved_at (bigint ms, nullable),
resolution_type (nullable), resolution_root_cause (nullable),
resolution_action_taken (nullable), resolution_preventive_measures (nullable),
resolution_time_spent_minutes (int, nullable)

INDEX: (device_id), (status), (severity)
```

### `alert_timeline`
Append-only. Never updated. One row per event.
```
id (int PK), alert_id (FK), timestamp (bigint ms UTC),
action, user_name (nullable), details (nullable), note (nullable)

INDEX: (alert_id, timestamp)
```

### `recoveries`
```
id (int PK), device_id (FK), alert_type, severity,
timestamp_utc (bigint ms), reading_value (nullable), reading_name (nullable),
is_duplicate (bool)
```

### `users`
```
id (UUID PK), name, role, company, token (UNIQUE)
```

---

## Status Transition Rules (enforced in `alert_service.py`)

```
new            → acknowledged   POST /alerts/:id/acknowledge
acknowledged   → resolved       POST /alerts/:id/resolve
new|acknowledged → dismissed    POST /alerts/:id/dismiss  (bonus)
resolved|dismissed → acknowledged  POST /alerts/:id/reopen  (bonus)

assign: allowed in {new, acknowledged} only — blocked in {resolved, dismissed}
notes:  allowed in ALL statuses — no status change
```

Invalid transitions → `409 Conflict` with message:
`"Cannot acknowledge an alert with status 'acknowledged'. Alert is already acknowledged."`

---

## Company Scoping Rule (NEVER break this)

All queries that touch alerts or devices **must include the company join in the same SQL predicate**. Two-step fetch-then-check is forbidden.

```python
# CORRECT — company filter inside the query
db.query(Alert).join(Device).filter(
    Alert.id == alert_id,
    Device.company == current_user.company
).first()

# WRONG — two-step (TOCTOU vulnerability)
alert = db.query(Alert).filter(Alert.id == alert_id).first()
if alert.device.company != current_user.company:  # ← DO NOT DO THIS
    raise 404
```

Single-ID endpoints return `404` for both not-found and wrong-company (never 403 — avoids confirming ID existence to cross-tenant callers).

---

## Timestamp Handling Rule

All `timestamp_*` fields stored as `bigint` (epoch milliseconds UTC). **Not Python datetime objects.** This sidesteps SQLAlchemy naive/aware comparison issues entirely — range queries compare integers.

Timezone conversion only at the edges:
- **Ingest:** epoch ms → `zoneinfo.ZoneInfo` → ISO 8601 string stored in `timestamp_local`
- **Readings endpoint:** parse user's `start`/`end` string in device timezone → epoch ms → query → serialize back to ISO 8601 with offset

---

## Duplicate Detection Strategy

| Type | Dedup Key |
|---|---|
| Readings | `(device_id, timestamp_utc, reading_name)` |
| Alerts | `(device_id, "alert", timestamp_utc)` |
| Recoveries | `(device_id, "recovery", timestamp_utc)` |

Duplicates stored with `is_duplicate=true`. Not discarded. Excluded from all queries by default. Ingest is idempotent — safe to restart server without creating duplicate records.

---

## Test Strategy

### Backend

**Unit tests** (`tests/unit/`) — mock repositories, zero DB. Test pure logic.
**Integration tests** (`tests/integration/`) — real in-memory SQLite test DB. Test full HTTP cycle.

#### Unit Test Coverage

**`test_transition_rules.py`** — exhaustive state machine:
| Scenario | Input | Expected |
|---|---|---|
| Valid: new → acknowledged | `enforce_transition("new", ["new"])` | No exception |
| Invalid: new → resolved (skip step) | `enforce_transition("new", ["acknowledged"])` | `HTTPException(409)` |
| Invalid: re-acknowledge | `enforce_transition("acknowledged", ["new"])` | `HTTPException(409)` |
| Invalid: resolve from new | `enforce_transition("new", ["acknowledged"])` | `HTTPException(409)` |
| Valid: acknowledged → resolved | `enforce_transition("acknowledged", ["acknowledged"])` | No exception |
| Invalid: assign on resolved | assign called with `status="resolved"` | `HTTPException(409)` |
| Valid: assign on new | assign called with `status="new"` | No exception |
| Valid: notes on any status | note on `resolved` alert | No exception, no status change |
| 409 message format | invalid transition | message names current status |

**`test_timezone_utils.py`** — correctness:
| Scenario | Input | Expected |
|---|---|---|
| Summer NY offset | CMP-001 epoch in July | `timestamp_local` ends `-04:00` |
| Winter NY offset | CMP-001 epoch in January | `timestamp_local` ends `-05:00` |
| Tokyo (no DST) | ESC-001 any epoch | `timestamp_local` ends `+09:00` |
| Parse NY start param | `"2026-04-10T08:00"` + `America/New_York` | Correct UTC epoch ms |
| DST fold (fall-back) | `"2026-11-01T01:30"` + `America/Chicago` | Returns fold=0 result, no exception |
| Parse Chicago start param | `"2026-06-15T09:00"` + `America/Chicago` | Correct UTC epoch ms (CDT) |

**`test_ingest_service.py`** — parsing and validation:
| Scenario | Expected |
|---|---|
| Valid reading → stored | `SensorReading` row created, `is_duplicate=false` |
| Reading above threshold | `breaches_threshold=true` |
| Reading below threshold | `breaches_threshold=false` |
| Duplicate reading | Second insert skipped, first has `is_duplicate=false` |
| Valid alert → stored | `Alert` row created, `status="new"` |
| Alert → timeline entry created | `AlertTimeline(action="created")` inserted |
| Valid recovery → stored | `Recovery` row, no alert auto-close |
| Missing `device_id` | Logged as malformed, skipped, no exception |
| Missing `message_type` | Logged as malformed, skipped, no exception |
| Missing `timestamp` | Logged as malformed, skipped, no exception |
| Unknown `device_id` | Logged, skipped, no exception |
| Input name not in `reading_types` | Logged, stored with `breaches_threshold=false` |
| Run ingest twice | Row counts identical (idempotent) |
| Summary log line | Logged at end: counts of each type |

**`test_alert_service.py`** — business logic:
| Scenario | Expected |
|---|---|
| `acknowledge` on `new` | `status="acknowledged"`, `acknowledged_at` set, timeline appended |
| `acknowledge` on `acknowledged` | `HTTPException(409)` |
| `acknowledge` on `resolved` | `HTTPException(409)` |
| `assign` on `new` | `assigned_to` set, timeline appended, status unchanged |
| `assign` on `acknowledged` | `assigned_to` updated, timeline appended |
| `assign` on `resolved` | `HTTPException(409)` |
| `resolve` on `acknowledged` | `status="resolved"`, all resolution fields stored, timeline appended |
| `resolve` on `new` | `HTTPException(409)` with message naming "new" |
| `resolve` on `resolved` | `HTTPException(409)` |
| `notes` on `new` | Timeline entry added, status unchanged |
| `notes` on `resolved` | Timeline entry added, status unchanged |
| Timeline entries ordered | `acknowledged` entry after `created` entry by timestamp |
| `resolve` response | Returns full alert with updated timeline |

#### Integration Test Coverage

**`test_auth.py`**:
| Scenario | Expected |
|---|---|
| No Authorization header | `401 Unauthorized` |
| Invalid token | `401 Unauthorized` |
| Missing `Bearer ` prefix | `401 Unauthorized` |
| Valid Brookfield token | `200`, user resolved correctly |

**`test_alerts_read.py`**:
| Scenario | Expected |
|---|---|
| `GET /alerts` Brookfield token | Only ELV-001, ELV-002, ESC-002, CMP-001 alerts |
| `GET /alerts` Hines token | Only Hines device alerts |
| `GET /alerts?severity=critical` | Filtered to critical only |
| `GET /alerts?status=new&status=acknowledged` | Both statuses returned |
| `GET /alerts?q=temperature` | Title/device search works |
| `GET /alerts/:id` own company | `200` with timeline |
| **`GET /alerts/:id` cross-company** | `404` (not 403, not 200) |
| `GET /alerts/:id` nonexistent | `404` |
| `GET /users` | Only users from requester's company |

**`test_alerts_mutations.py`**:
| Scenario | Expected |
|---|---|
| Full workflow: new→acknowledge→assign→note→resolve | All steps 200; final timeline has 5 entries |
| `POST acknowledge` on `new` | `200`, `status="acknowledged"`, timeline updated |
| `POST acknowledge` on `acknowledged` | `409` with status in message |
| `POST acknowledge` cross-company alert | `404` |
| `POST resolve` on `new` | `409` |
| `POST resolve` on `acknowledged` | `200`, `status="resolved"` |
| `POST resolve` missing required field | `422 Unprocessable Entity` |
| `POST assign` on `new` | `200`, `assigned_to` set |
| `POST assign` on `resolved` | `409` |
| `POST assign` unknown `assignee_id` | `404` |
| `POST assign` cross-company assignee | `404` |
| `POST notes` any status | `200`, timeline appended |
| After resolve: `GET /alerts/:id` | `status="resolved"`, timeline complete |
| Concurrent acknowledge (two requests) | One `200`, one `409` — no duplicate timeline entries |

**`test_devices_api.py`**:
| Scenario | Expected |
|---|---|
| `GET /devices` Brookfield | 4 devices returned |
| `GET /devices/:id` own company | Device details |
| `GET /devices/:id` cross-company | `404` |
| `GET /devices/:id/readings?start=...&end=...` | Timestamps in device local tz |
| `GET /devices/:id/readings` missing `start` | `422` |
| `GET /devices/:id/readings` missing `end` | `422` |
| Readings response `timestamp_local` NY summer | Offset `-04:00` |
| Readings response excludes duplicates | `is_duplicate=true` rows absent |

**`test_ingest.py`**:
| Scenario | Expected |
|---|---|
| Full ingest on provided data | ~774 readings, ~26 alerts, ~15 recoveries |
| All alerts have `status="new"` | Verified by count query |
| All alerts have `created` timeline entry | Verified |
| 2 malformed messages | Appear in stderr log, not in DB |
| Idempotency: ingest twice | Counts identical |

---

### Frontend

**Unit tests** — co-located with components. Test in isolation (no API calls).
**Integration tests** — `__tests__/` directory. Use MSW to intercept RTK Query calls. Test full rendered pages.

#### Unit Test Coverage

**`SeverityChip.test.tsx`**:
- `critical` → renders with red background
- `warning` → renders with orange background
- `info` → renders with blue color
- Label text matches severity value

**`StatusBadge.test.tsx`**:
- `new` → renders "New" badge
- `acknowledged` → renders "Acknowledged" badge
- `resolved` → renders "Resolved" badge
- `dismissed` → renders "Dismissed" badge

**`AlertTimeline.test.tsx`**:
- Empty timeline array → renders gracefully (no crash)
- `created` action → shows correct icon
- `acknowledged` action → shows correct icon + user name
- `assigned` action → shows assignee name in details
- `resolved` action → shows resolution type in details
- `note` action → renders note text
- Entries rendered in chronological order
- Timestamps displayed as relative time

**`AddNoteForm.test.tsx`**:
- Submit button disabled when input empty
- Submit button enabled when input has text
- `onSubmit` called with note text on submit
- Input clears after successful submit
- Submit button shows loading state while submitting

**`ResolveDialog.test.tsx`**:
- Dialog hidden by default; visible when `open=true`
- `resolutionType` required — error shown after blur when empty
- `rootCause` required — error shown after blur when empty
- `actionTaken` required — error shown after blur when empty
- `preventiveMeasures` optional — no error when empty
- Submit button disabled while any required field invalid
- Submit button enabled when all required fields valid
- `timeSpentMinutes` accepts only positive numbers
- API error message shown inside dialog on 409 response
- Dialog stays open on API error
- Dialog closes on successful submit

**`AssignDialog.test.tsx`**:
- Renders user list from `getUsers()` response
- Highlights current assignee visually
- Search input filters displayed users (client-side)
- Assign button disabled when no user selected
- Assign button enabled after selecting a user
- Optional note field visible
- Calls assign mutation with correct `assignee_id` and `note`
- Closes on success

**`filtersSlice.test.ts`**:
- Initial state: all filters empty/null, `sortBy` defaults to `"time"`, `sortDir` defaults to `"desc"`
- `setSeverity(["critical"])` → state updated
- `setStatus(["new"])` → state updated
- `setDeviceId("ELV-001")` → state updated
- `setSearchQuery("temperature")` → state updated
- `setSortBy("severity")` → state updated
- `setSortBy("status")` → state updated
- `setSortDir("asc")` → state updated
- `clearFilters()` → all filters AND sort reset to initial state

**`useAlertActions.test.ts`**:
- Initially both dialogs closed
- `openResolve()` → resolve dialog open, assign dialog closed
- `openAssign()` → assign dialog open, resolve dialog closed
- `closeAll()` → both dialogs closed

**`formatters.test.ts`**:
| Input | Expected |
|---|---|
| 3 minutes ago | "3m ago" |
| 2 hours ago | "2h ago" |
| 1 day ago | "1d ago" |
| 3 days ago | "3d ago" |
| ISO 8601 with offset | formatted correctly |
| invalid date | graceful fallback ("—") |

**`errorHelpers.test.ts`**:
- RTK Query 409 error → extracts `detail` string
- RTK Query 422 error → extracts first validation message
- Network error (no response) → returns generic message
- Unknown error shape → returns generic fallback

**`SeverityChip.test.tsx`** + **`StatusBadge.test.tsx`** color maps:
- All severity values in `severity.ts` constants have a matching color
- All status values in `alertStatus.ts` constants have a matching color

#### Frontend Integration Tests (MSW — test environment only, never production)

> MSW runs only inside `__tests__/` under Jest. The `msw` package is a `devDependency`.
> No MSW import ever appears inside `src/`. The production app always makes real HTTP calls.

**`alerts.page.test.tsx`** (MSW intercepts RTK Query calls):
- Renders summary bar with counts from API
- Renders alert table rows
- Clicking "New" chip filters table
- Severity chip multi-select works
- Search input calls API with `q` param
- "Acknowledge" quick action button shows only on `new` rows
- Clicking "Acknowledge" calls mutation; row status updates
- Loading skeleton shown while API pending
- Error state shown when API returns 500
- Empty state shown when API returns empty array

**`alertDetail.page.test.tsx`** (MSW intercepts):
- Renders alert header with title, severity, status, device
- Shows metric card for threshold alerts (reading_value + threshold present)
- Hides metric card for non-threshold alerts (`door_fault`)
- `new` alert: "Acknowledge" + "Assign" buttons visible; "Resolve" hidden
- `acknowledged` alert: "Resolve" + "Assign" buttons visible; "Acknowledge" hidden
- `resolved` alert: no action buttons visible
- Timeline renders all entries in order
- Add Note form submits and timeline updates (MSW returns updated alert)
- "Acknowledge" button calls mutation; status badge updates; buttons re-render for new status
- Loading skeleton shown while API pending
- 404 error shows error state

---

## Python venv Rule (MANDATORY)

All backend work runs inside `api/.venv`. Never use system Python.

```bash
# First-time setup
cd api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -r requirements-dev.txt

# Every session — activate first, then run anything
source api/.venv/bin/activate
python --version   # confirm 3.12

# When adding a new library
pip install <package>
pip freeze > requirements.txt   # or requirements-dev.txt if it's test/lint only
```

`api/.venv/` is in `.gitignore`. Never commit it.

---

## Docker — CLI Only (Colima, no Docker Desktop)

Docker Desktop does not play well with Mac. Use **Colima** — a lightweight, CLI-only Docker runtime.

```bash
# One-time install (CLI only, no GUI app)
brew install colima docker docker-compose

# Start Colima runtime (do this before docker-compose)
colima start --cpu 2 --memory 4

# Run the project
docker-compose up --build      # first run
docker-compose up              # subsequent runs
docker-compose down            # stop

# Check Colima status
colima status
```

`docker-compose.yml` lives at the project root. It wires `api` + `web` together. Colima is a reviewer prerequisite — document in README.

---

## Makefile Commands

```makefile
# Backend (always run after: source api/.venv/bin/activate)
make api-install     # pip install -r requirements.txt -r requirements-dev.txt (into active venv)
make api-dev         # uvicorn app.main:app --reload
make api-test        # pytest tests/ -v --cov=app
make api-test-unit   # pytest tests/unit/ -v
make api-test-int    # pytest tests/integration/ -v
make api-lint        # ruff check app/ tests/
make api-typecheck   # mypy app/
make api-migrate     # alembic upgrade head

# Frontend
make web-install     # npm install
make web-dev         # next dev
make web-test        # jest --watchAll=false
make web-test-watch  # jest --watch
make web-lint        # eslint src/
make web-typecheck   # tsc --noEmit

# Both
make install         # make api-install && make web-install
make test            # make api-test && make web-test
make dev             # starts both services concurrently
make docker-up       # colima start && docker-compose up --build
```

---

## Phase Breakdown (Must-Have First)

### Phase 0 — Foundation
**Goal:** Both services boot. DB schema exists. `.env` wired. Health endpoint live.
**Exit condition:** `make api-dev` → `GET /health` returns 200. `make web-dev` → Next.js starts with no TypeScript errors.

### Phase 1 — Models + Ingest + Seed
**Goal:** All 816 messages parsed, validated, stored. 2 malformed logged. Users seeded. Ingest idempotent.
**Exit condition:** `SELECT count(*) FROM alerts WHERE status='new'` = ~26. Restart server → count unchanged.

### Phase 2 — Read API
**Goal:** All read endpoints live, company-scoped, timezone-correct.
**Exit condition:** Brookfield token returns only Brookfield alerts. Timezone offsets correct on readings.

### Phase 3 — Triage Mutations
**Goal:** Four mutations with transition enforcement and timeline appends.
**Exit condition:** Full workflow via Swagger UI. 409 returned for invalid transitions.

### Phase 4 — Frontend Core (Queue + Detail)
**Goal:** Alert Queue and Detail wired to live API. RTK Query fetching. No mock data.
**Exit condition:** Queue loads real data. Filters work. Detail renders timeline. Theme toggle works.

### Phase 5 — Dialogs + Forms
**Goal:** Resolve and Assign dialogs with Formik + Yup validation.
**Exit condition:** Resolve form validates inline, submits, timeline updates. Assign shows users.

### Phase 6 — Polish + Error States
**Goal:** Loading skeletons, empty states, error toasts, responsive layout, bulk select.
**Exit condition:** All screens functional at 375/768/1280px. 409 surfaces correct message.

### Phase 7 — Tests
**Goal:** Unit tests for transition rules + timezone utils + alert service. Integration tests for full HTTP cycle. Frontend unit tests for components + slices.
**Exit condition:** `make test` passes. Backend coverage ≥ 70%.

### Phase 8 — Documentation
**Goal:** README and SOLUTION.md complete. Fresh clone runs in < 5 minutes.
**Exit condition:** Reviewer can follow README and have both services running without assistance.

### Phase 9 (Bonus) — Docker + Analytics + Extras
Docker Compose (Colima CLI), ECharts analytics screen, dismiss/reopen, bulk API, pagination.

---

## Bonus Items Tracker (12 total, in assignment priority order)

| # | Bonus Item | Complexity | In Plan? |
|---|---|---|---|
| 1 | **Docker** — `docker-compose up` brings api + web | Low | Phase 9 ✅ |
| 2 | **Analytics screen** — ECharts: MTTR, donut, bar, trend line | High | Phase 9 ✅ |
| 3 | **Optimistic UI updates** — roll back on server rejection | Medium | Phase 9 |
| 4 | **`dismiss` + `reopen` mutations** — API + UI | Low | Phase 9 ✅ |
| 5 | **Bulk actions** — `POST /alerts/bulk/acknowledge`, bulk assign | Medium | Phase 9 ✅ |
| 6 | **Pagination** on list endpoints | Low | Phase 9 ✅ |
| 7 | **Daily aggregate stats** — `GET /devices/:id/stats` | Medium | Phase 9 |
| 8 | **Out-of-order message handling** | Medium | Phase 9 |
| 9 | **Tests** — 1 meaningful API integration + 1 frontend test | Low | Phase 7 ✅ (already in must-have plan) |
| 10 | **Anomaly flagging** — unusual readings vs. recent history | High | Phase 9 |
| 11 | **Keyboard shortcuts** — `A` to acknowledge selected | Low | Phase 9 |
| 12 | **Accessibility pass** — semantic roles, focus, contrast | Medium | Phase 9 |

**Must-attempt bonuses (highest evaluator value):** #1 Docker, #9 Tests (already planned), #4 dismiss/reopen, #6 Pagination

---

## Implementation Plan

> Full detailed plan with 14 implementation units, test scenarios, and risk analysis:
> **`docs/plans/2026-05-30-001-feat-knaq-iot-triage-system-plan.md`**
>
> Do not start a phase until the previous phase's exit condition passes.

---

## Architectural Decisions Log

| Decision | Reason |
|---|---|
| SQLite dev / PostgreSQL-compatible via SQLAlchemy | Zero reviewer setup friction |
| Triage state inline in `alerts` table | Alert + lifecycle always co-located; simpler queries |
| `alert_timeline` separate table | Append-only, queryable, no re-serialization |
| Recoveries do NOT auto-close alerts | Human triage always required; recovery is informational |
| Duplicate = (device_id, timestamp, input_name) for readings | No message IDs; epoch-ms collision is best proxy |
| Company scoping in-query, never two-step | TOCTOU vulnerability prevention |
| Timestamps as bigint epoch ms, not Python datetime | Sidesteps SQLAlchemy naive/aware comparison issues |
| Bearer token → user lookup (not JWT) | Simple wiring that proves multi-tenancy |
| Pessimistic UI updates (server confirms first) | Auth trail requires accuracy; simpler error handling |
| Layered architecture (router → service → repository) | Testability; business logic isolated from HTTP + DB |
| Alembic for migrations | Production-safe; `create_all()` is dev-only anti-pattern |
| SQLite WAL mode on startup | Concurrent reads during ingest write burst |
| DST fold: fold=0 default | Standard behavior; documented in SOLUTION.md |
| folder-per-component pattern in frontend | Scales for large teams; barrel exports clean imports |
| MSW for frontend integration tests — test env only | Tests RTK Query cache behavior without live backend; NEVER imported inside `src/`; production app always calls real API |
| `sortBy` + `sortDir` in `filtersSlice` | Assignment requires sort by severity/time/status on Alert Queue; client-side state, not a query param |
| Alert Detail "Assignment section" — separate from action buttons | Assignment requires current assignee display + "Change" button as a dedicated UI section, not just the dialog |
| No GitHub Actions CI, no pre-commit hooks | Assignment explicitly states CI/CD pipelines are NOT evaluated; time better spent on UI polish and correctness |

---

## Codex Handoff

> To be filled in before any agent handoff. Leave blank until ready.
