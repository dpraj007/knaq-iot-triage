---
title: "feat: Knaq IoT Alert Triage & Resolution System — Full-Stack Implementation"
type: feat
status: active
date: 2026-05-30
origin: ASSIGNMENT.md
---

# feat: Knaq IoT Alert Triage & Resolution System

## Overview

Build a two-service, single-repo full-stack application that:
1. **Ingests** ~800 raw IoT sensor messages from `data/sensor_messages.json`, validates them, deduplicates, and stores structured readings + alerts in a queryable, multi-tenant database.
2. **Exposes a REST API** with bearer-token auth, company scoping, timezone-aware readings, and four required triage mutations (acknowledge, assign, resolve, notes) with server-enforced status transitions and audit timelines.
3. **Renders a web frontend** (Next.js 14, MUI v5, RTK Query) where building managers triage alerts through a queue, detail view, resolve dialog, and assign dialog — all reading from and writing to the live API.

---

## Problem Frame

Knaq devices push raw messages to the cloud but there is no pipeline to validate, store, or query them. When alerts fire there is no way to triage or audit them. This assessment closes both gaps end-to-end: ingest → store → query → triage → audit trail.

Three companies (Brookfield Properties, Hines, Mitsui Fudosan) share the platform; data must be strictly scoped per company. Alerts require human triage, not automated resolution.

---

## Requirements Trace

- R1. Ingest 816 messages; distinguish reading / alert / recovery; handle 2 malformed messages without crashing
- R2. Validate readings against device thresholds; flag breaches; deduplicate
- R3. Alerts start in `status=new` with a `created` timeline entry
- R4. Bearer token resolves to a user with a company; all list queries scoped to that company
- R5. `GET /alerts`, `GET /alerts/:id`, `GET /devices`, `GET /devices/:id`, `GET /devices/:id/readings` (timezone-correct), `GET /users`
- R6. Four mutations: acknowledge, assign, resolve, notes — each appending a timeline entry
- R7. Status transitions enforced server-side: `new→acknowledged→resolved`; invalid transitions return 409
- R8. Frontend: Alert Queue (summary bar, filters, table, quick actions), Alert Detail (header, timeline, add note, contextual buttons)
- R9. Resolve Dialog: Formik + Yup, five fields, inline validation, POST on submit
- R10. Assign Dialog: user list from GET /users, highlights current assignee, optional note
- R11. Dark + light theme toggle; MUI Knaq brand colors; responsive at 375/768/1280px
- R12. Loading, empty, and error states on every screen
- R13. README.md with exact setup commands; SOLUTION.md with trade-off disclosure + AI tool disclosure

---

## Scope Boundaries

- No production deployment or CI/CD
- No real authentication (hardcoded tokens are sufficient)
- No test coverage as a target percentage — one meaningful integration test + one frontend test is the quality signal
- No pixel-perfect design — consistent MUI usage is the bar
- Recoveries do NOT auto-close matched alerts (human triage is always required; recovery is informational)

### Deferred to Separate Tasks (Phase 8 Bonus)
- `docker-compose.yml` for one-command bring-up
- Analytics / ECharts screen
- `dismiss` and `reopen` mutations
- Bulk acknowledge/assign API endpoints
- Pagination on `/alerts`
- Daily aggregate stats endpoint (`GET /devices/:id/stats`)
- Keyboard shortcuts
- Accessibility pass

---

## Context & Research

### Technology Stack
- **Backend:** Python 3.12, FastAPI 0.115+, SQLAlchemy 2.x, Pydantic v2, `zoneinfo` (stdlib), `python-dateutil`, `uvicorn`
- **Database:** SQLite for dev (zero setup for reviewer); SQLAlchemy dialect-neutral schema so swapping to PostgreSQL requires only changing `DATABASE_URL`
- **Frontend:** Next.js 14 (App Router), TypeScript 5 strict, MUI v5, Redux Toolkit 2.x, RTK Query, Formik + Yup
- **Test tools:** `pytest` + `httpx` (backend), Vitest + React Testing Library (frontend)

### No existing codebase — greenfield
All patterns must be established from scratch. Key references from the assignment spec and industry conventions:
- FastAPI lifespan event (not deprecated `@app.on_event`) for startup ingest
- RTK Query tag-based cache invalidation (`providesTags` / `invalidatesTags`)
- MUI `createTheme` + `ThemeProvider` + `useColorScheme` for dark/light
- SQLAlchemy 2.x `Session` with `with` context manager (not legacy `session.commit()` style)

---

## Key Technical Decisions

- **SQLite dev / PostgreSQL-compatible schema:** Zero reviewer setup friction; SQLAlchemy abstracts the dialect. Documented in SOLUTION.md.
- **Triage state inline in `alerts` table (not separate triage table):** Alert and its state are always co-located; simplifies every query. One row = one alert = one triage lifecycle. Downside: nullable columns for resolution fields — acceptable tradeoff.
- **`alert_timeline` as a separate table (not a JSON column):** Ordered, queryable, appendable without re-serializing the whole blob. Append-only; never updated.
- **Duplicate detection: `(device_id, timestamp, input_name)` for readings; `(device_id, message_type, timestamp)` for alerts/recoveries:** No message IDs exist. Epoch millisecond collisions are the best proxy for exact duplicates. Stored with `is_duplicate=true`, excluded from queries, not discarded — keeps raw data intact.
- **Recoveries stored separately; do NOT auto-close alerts:** Recovery means the condition resolved on the device — a human still decides the triage outcome. This is explicitly noted in SOLUTION.md.
- **Bearer token → user lookup table (no JWT):** Simple wiring that proves multi-tenancy without JWT complexity overhead. Tokens are hardcoded. If time allows, upgrade to signed tokens.
- **Alert titles derived at ingest time:** Raw alerts have no `title` field. Derive: `"{alert_type.replace('_', ' ').title()} on {device.name}"` — e.g., "High Temperature Alert on HVAC Compressor Unit A". Stored in the DB so search works server-side.
- **RTK Query pessimistic updates (server confirms before UI updates):** Auth trail requires accuracy. Optimistic UI is a bonus, not required. On 409 / 4xx, the UI shows the error — no rollback needed because the UI never advanced.
- **Company scoping via join, applied in-query (not application logic):** `alerts` has `device_id`; `devices` has `company`. Every query — including single-ID lookups — includes `JOIN devices ON alerts.device_id = devices.device_id WHERE devices.company = :company` in the same SQL predicate as the PK filter. Two-step fetch-then-check is forbidden: it creates a TOCTOU window. Single-ID endpoints return 404 for both not-found and wrong-company.
- **Ingest is idempotent:** Startup ingest checks `(device_id, timestamp, input_name)` before inserting. Safe to restart the server without creating duplicate records.

---

## Open Questions

### Resolved During Planning

- **Should readings that breach a threshold create an alert, or just be flagged?** → Flag only (`breaches_threshold=true` on the reading row). The data already contains explicit `alert` messages from the device; creating synthetic alerts would duplicate them and confuse the triage queue.
- **Where does the alert title come from?** → Derived at ingest from `alert_type + device.name`. Stored in the DB column.
- **Should `assign` change `status`?** → No. Assign is orthogonal to status. Blocked in terminal statuses (`resolved`, `dismissed`). Allowed only in `{new, acknowledged}`.
- **What counts as a terminal status?** → `resolved` and `dismissed` (bonus). `acknowledge`, `assign`, and `resolve` raise 409 against terminal statuses. `acknowledge` additionally raises 409 if already acknowledged (idempotent guard).
- **Timezone response format?** → ISO 8601 with UTC offset included (e.g., `"2026-04-12T09:15:00-04:00"`). Unambiguous for the frontend.
- **DST fold ambiguity in start/end parsing?** → `start`/`end` params are parsed with `zoneinfo.ZoneInfo` default fold=0 (wall-clock first occurrence). This is the standard behavior; documented in SOLUTION.md as an accepted limitation. Edge case only affects queries during the ~1-hour DST fall-back window.
- **Timestamp storage format?** → All `timestamp_utc` fields stored as `bigint` (epoch milliseconds). NOT stored as Python datetime objects. This sidesteps SQLAlchemy naive/aware comparison issues entirely — range queries compare integers.
- **Company scoping on single-ID lookups?** → Company filter MUST be inside the same SQL query as the PK filter — never a two-step fetch-then-check. Pattern: `WHERE alerts.id = :id AND devices.company = :company`. Returns 404 for both not-found and wrong-company (avoids confirming ID existence to cross-tenant callers).
- **Concurrent acknowledge race?** → Guard: `acknowledge` checks `status == "new"` in the same transaction that updates it. Two concurrent requests: the second will find `status == "acknowledged"` and return 409. SQLite serializes writes; PostgreSQL needs `SELECT ... FOR UPDATE`.
- **AlertTimeline idempotency on restart?** → Ingest checks whether an `alerts` row already exists before inserting. If alert already has `status="new"`, skip insertion of both the `alerts` row and its `created` timeline entry. No duplicate timeline entries on restart.
- **SQLite write contention during ingest?** → Enable WAL mode (`PRAGMA journal_mode=WAL`) at connection time to allow concurrent reads during the startup ingest write burst.

### Deferred to Implementation

- Exact index choices beyond the obvious PKs and `(device_id, timestamp)` — profile after ingest and see query plans
- Whether to stream ingest progress to a startup log or just log at end — decide based on actual ingest duration
- Exact MUI component choices for skeleton shapes — implement and adjust based on visual result

---

## Output Structure

```
knaq-iot-triage/
  api/
    app/
      __init__.py
      main.py                       # App factory + lifespan
      config.py                     # Pydantic Settings
      database.py                   # engine, SessionLocal, Base, get_db
      exceptions.py                 # Custom exception hierarchy
      middleware/
        __init__.py
        request_id.py
        logging.py
      models/
        __init__.py
        device.py
        alert.py
        alert_timeline.py
        sensor_reading.py
        recovery.py
        user.py
      schemas/
        __init__.py
        alert.py
        device.py
        user.py
        common.py
      repositories/
        __init__.py
        base.py
        alert_repository.py
        device_repository.py
        user_repository.py
      services/
        __init__.py
        alert_service.py
        ingest_service.py
        auth_service.py
      routers/
        __init__.py
        alerts.py
        devices.py
        users.py
      dependencies/
        __init__.py
        auth.py
    alembic/
      versions/
        0001_initial_schema.py
      env.py
      alembic.ini
    scripts/
      seed_users.py
    tests/
      __init__.py
      conftest.py
      factories/
        __init__.py
        alert_factory.py
        device_factory.py
        user_factory.py
      unit/
        __init__.py
        test_transition_rules.py
        test_timezone_utils.py
        test_ingest_service.py
        test_alert_service.py
      integration/
        __init__.py
        test_health.py
        test_auth.py
        test_alerts_read.py
        test_alerts_mutations.py
        test_devices_api.py
        test_ingest.py
    pyproject.toml
    requirements.txt
    requirements-dev.txt
    .env.example
  web/
    src/
      app/
        alerts/
          page.tsx
        alerts/[id]/
          page.tsx
        analytics/
          page.tsx
        layout.tsx
        providers.tsx
        error.tsx
        not-found.tsx
      features/
        alerts/
          api/
            alertsApi.ts
          components/
            AlertTable/
              AlertTable.tsx
              AlertTable.test.tsx
              index.ts
            SummaryBar/
              SummaryBar.tsx
              SummaryBar.test.tsx
              index.ts
            AlertTimeline/
              AlertTimeline.tsx
              AlertTimeline.test.tsx
              index.ts
            AddNoteForm/
              AddNoteForm.tsx
              AddNoteForm.test.tsx
              index.ts
            ResolveDialog/
              ResolveDialog.tsx
              ResolveDialog.test.tsx
              index.ts
            AssignDialog/
              AssignDialog.tsx
              AssignDialog.test.tsx
              index.ts
          hooks/
            useAlertActions.ts
            useAlertActions.test.ts
          slices/
            filtersSlice.ts
            filtersSlice.test.ts
          types/
            index.ts
      components/
        ui/
          SeverityChip/
            SeverityChip.tsx
            SeverityChip.test.tsx
            index.ts
          StatusBadge/
            StatusBadge.tsx
            StatusBadge.test.tsx
            index.ts
          LoadingSkeleton/
            LoadingSkeleton.tsx
            index.ts
          EmptyState/
            EmptyState.tsx
            EmptyState.test.tsx
            index.ts
          ErrorState/
            ErrorState.tsx
            ErrorState.test.tsx
            index.ts
        layout/
          AppBar/
            AppBar.tsx
            index.ts
          ThemeToggle/
            ThemeToggle.tsx
            index.ts
      constants/
        routes.ts
        severity.ts
        alertStatus.ts
      utils/
        formatters.ts
        formatters.test.ts
        errorHelpers.ts
        errorHelpers.test.ts
      lib/
        store/
          index.ts
        theme/
          index.ts
        auth/
          index.ts
    __tests__/
      setup.ts
      handlers/
        alertHandlers.ts
        deviceHandlers.ts
        userHandlers.ts
      alerts.page.test.tsx
      alertDetail.page.test.tsx
    jest.config.ts
    jest.setup.ts
    next.config.ts
    tsconfig.json
    .eslintrc.json
    .prettierrc
    package.json
    .env.example
  data/
    devices.json
    sensor_messages.json
  docs/
    plans/
      2026-05-30-001-feat-knaq-iot-triage-system-plan.md
  Makefile
  docker-compose.yml        # Bonus — Colima CLI, no Docker Desktop
  .gitignore
  CLAUDE.md
  README.md
  SOLUTION.md
```

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

### Ingest Pipeline

```
startup lifespan event
  → read data/devices.json → upsert all 10 devices
  → read data/sensor_messages.json → iterate 816 messages
      for each message:
        missing (device_id OR message_type OR timestamp) → log malformed, skip
        device_id not in devices table → log unknown device, skip
        message_type = "reading"
          → for each input in inputs:
              check duplicate (device_id, timestamp, input_name)
              validate input_name ∈ device.reading_types
              check input_value against alert_thresholds → set breaches_threshold
              insert SensorReading(is_duplicate=T/F, breaches_threshold=T/F)
        message_type = "alert"
          → check duplicate (device_id, "alert", timestamp)
              derive title from alert_type + device.name
              insert Alert(status="new")
              insert AlertTimeline(action="created")
        message_type = "recovery"
          → check duplicate (device_id, "recovery", timestamp)
              insert Recovery
              (no auto-close of alerts)
```

### Status Transition State Machine

```
States: new | acknowledged | resolved | dismissed (bonus)

Transitions:
  new          → acknowledged  (acknowledge)
  acknowledged → resolved      (resolve)
  new          → dismissed     (dismiss — bonus)
  acknowledged → dismissed     (dismiss — bonus)
  resolved     → acknowledged  (reopen — bonus)
  dismissed    → acknowledged  (reopen — bonus)

assign: allowed in {new, acknowledged}; no state change
notes:  allowed in all states; no state change

Invalid transition → 409 Conflict:
  "Cannot {action} an alert with status '{current}'. ..."
```

### RTK Query Cache Tag Strategy

```
Tags defined:
  Alert       = { type: 'Alert', id: alertId }
  AlertList   = { type: 'Alert', id: 'LIST' }
  Device      = { type: 'Device', id: deviceId }
  DeviceList  = { type: 'Device', id: 'LIST' }
  UserList    = { type: 'User', id: 'LIST' }

getAlerts          → providesTags: [AlertList]
getAlertById       → providesTags: [Alert(id)]
acknowledge/assign/
resolve/notes      → invalidatesTags: [Alert(id), AlertList]
```

This ensures both the queue count badges and the detail timeline refresh after every mutation.

### Company Scoping Join Pattern (SQL)

```sql
SELECT a.*
FROM alerts a
JOIN devices d ON a.device_id = d.device_id
WHERE d.company = :user_company
  AND (filters...)
```

This pattern repeats in every alert list query. Implemented as a reusable SQLAlchemy query base.

---

## Implementation Units

- [ ] **Unit 1: API Foundation — app factory, config, database, health endpoint, tooling**

  **Goal:** FastAPI app boots with SQLAlchemy schema, CORS configured, health endpoint live. Code quality tooling configured.

  **Requirements:** R4 (auth wiring), foundation for all subsequent units

  **Dependencies:** None

  **Files:**
  - Create: `api/app/main.py`
  - Create: `api/app/config.py`
  - Create: `api/app/database.py`
  - Create: `api/app/exceptions.py`
  - Create: `api/app/middleware/request_id.py`
  - Create: `api/app/middleware/logging.py`
  - Create: `api/requirements.txt`
  - Create: `api/requirements-dev.txt`
  - Create: `api/pyproject.toml`
  - Create: `api/.env.example`
  - Create: `api/alembic/` (init with `alembic init`)
  - Create: `Makefile` (root)
  - Test: `api/tests/integration/test_health.py`

  **Approach:**
  - `config.py`: `class Settings(BaseSettings)` from `pydantic-settings`. Fields: `database_url`, `cors_origins`, `log_level`. Loaded once at import, exported as singleton `settings`.
  - `database.py`: exports `engine`, `SessionLocal`, `Base`, `get_db`. For SQLite: `connect_args={"check_same_thread": False}` + WAL mode via `event.listen(engine, "connect", set_wal)`. PostgreSQL: no WAL needed.
  - `main.py`: FastAPI lifespan (`@asynccontextmanager`) — not deprecated `@app.on_event`. CORS middleware from `settings.cors_origins`. Routers included with prefix `/`. `GET /health` returns `{"status": "ok", "db": "ok"}` (checks DB connectivity).
  - `exceptions.py`: `KnaqException(HTTPException)` base; `NotFoundError(404)`, `TransitionError(409)`, `AuthError(401)`.
  - `middleware/request_id.py`: injects `X-Request-ID` header (generates UUID if not present).
  - `middleware/logging.py`: structured JSON log per request: method, path, status, duration_ms, request_id.
  - `pyproject.toml`: `[tool.ruff]`, `[tool.mypy]` (strict), `[tool.pytest.ini_options]` (testpaths, asyncio_mode).
  - Alembic `env.py`: reads `settings.database_url`, imports `Base.metadata` for autogenerate.

  **Test scenarios:**
  - Happy path: `GET /health` returns 200 `{"status": "ok"}`
  - Integration: app starts without errors when `DATABASE_URL` points to fresh SQLite
  - Edge case: missing `DATABASE_URL` env var → falls back to SQLite default, no crash

  **Note on venv:** All Python commands run inside `api/.venv`. Setup: `python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt -r requirements-dev.txt`. Every subsequent session: `source api/.venv/bin/activate` before running anything. Never use system Python.

  **Verification:** `source api/.venv/bin/activate && uvicorn app.main:app --reload` starts without errors; `/health` 200; `/docs` loads Swagger UI; `ruff check app/` passes; `mypy app/` passes.

---

- [ ] **Unit 2: Data Models (SQLAlchemy ORM) + Alembic Initial Migration**

  **Goal:** Full ORM schema across six model files. Alembic migration generated and runnable.

  **Requirements:** R1, R2, R3, R4

  **Dependencies:** Unit 1

  **Files:**
  - Create: `api/app/models/device.py`
  - Create: `api/app/models/alert.py`
  - Create: `api/app/models/alert_timeline.py`
  - Create: `api/app/models/sensor_reading.py`
  - Create: `api/app/models/recovery.py`
  - Create: `api/app/models/user.py`
  - Create: `api/app/models/__init__.py`  (re-exports all models so Alembic can discover them)
  - Create: `api/alembic/versions/0001_initial_schema.py`

  **Approach:**
  - One model per file. Each file imports `Base` from `database.py`.
  - `models/__init__.py` imports all models so `Base.metadata` is fully populated when Alembic runs `autogenerate`.
  - **`Device`:** `device_id` (String PK), `type`, `company`, `name`, `location`, `timezone`, `floor_count` (nullable Int), `installed_date`, `reading_types` (JSON), `alert_thresholds` (JSON)
  - **`SensorReading`:** `id` (Int PK autoincrement), `device_id` (FK), `timestamp_utc` (BigInt), `reading_name`, `reading_value` (Float), `breaches_threshold` (Bool), `is_duplicate` (Bool default False), `raw_json` (JSON). Index on `(device_id, timestamp_utc)`.
  - **`Alert`:** `id` (UUID PK, `default=uuid4`), `device_id` (FK), `alert_type`, `severity`, `title`, `threshold` (nullable Float), `reading_value` (nullable Float), `reading_name` (nullable), `timestamp_utc` (BigInt), `timestamp_local` (String ISO-8601), `status` (String default "new"), `assigned_to` (nullable UUID FK → users.id), `acknowledged_at` (nullable BigInt), `resolved_at` (nullable BigInt), resolution fields (all nullable). Indexes on `(device_id)`, `(status)`, `(severity)`.
  - **`AlertTimeline`:** `id` (Int PK), `alert_id` (UUID FK cascade delete), `timestamp` (BigInt), `action`, `user_name` (nullable), `details` (nullable), `note` (nullable). Index on `(alert_id, timestamp)`.
  - **`Recovery`:** `id` (Int PK), `device_id` (FK), `alert_type`, `severity`, `timestamp_utc` (BigInt), `reading_value` (nullable Float), `reading_name` (nullable), `is_duplicate` (Bool default False).
  - **`User`:** `id` (UUID PK), `name`, `role`, `company`, `token` (String, unique=True).
  - **Migration:** `alembic revision --autogenerate -m "initial_schema"` then `alembic upgrade head`. Lifespan calls `alembic upgrade head` programmatically (not `create_all`) — production-safe.

  **Test scenarios:**
  - Happy path: `alembic upgrade head` on fresh DB creates all tables without error
  - Happy path: Re-running `alembic upgrade head` (server restart) is a no-op, no data loss
  - Integration: `alembic downgrade -1` rolls back cleanly

  **Verification:** `alembic upgrade head` succeeds; `sqlite3 knaq.db .tables` shows all six tables; `alembic current` shows `head`.

---

- [ ] **Unit 3: User Seeding**

  **Goal:** Six seeded users across three companies with known bearer tokens.

  **Requirements:** R4, R13 (README must document tokens)

  **Dependencies:** Unit 2

  **Files:**
  - Create: `api/seed_users.py`

  **Approach:**
  - Called from lifespan after `create_all`; idempotent (upsert by token)
  - Tokens: `token-alice-brookfield`, `token-bob-brookfield`, `token-carol-hines`, `token-dave-hines`, `token-eve-mitsui`, `token-frank-mitsui`
  - Companies: Brookfield Properties (Alice, Bob), Hines (Carol, Dave), Mitsui Fudosan (Eve, Frank)
  - Roles: Building Manager / Technician alternating

  **Test scenarios:**
  - Happy path: Running seed twice does not create duplicate users
  - Happy path: All 6 users present after seed; each has unique token; each has correct company

  **Verification:** `SELECT count(*) FROM users` returns 6; `SELECT company FROM users GROUP BY company` returns 3 companies.

---

- [ ] **Unit 4: Ingest Service + Repositories**

  **Goal:** All 816 messages parsed, validated, deduplicated, and stored via the service/repository pattern. 2 malformed messages logged without crashing.

  **Requirements:** R1, R2, R3

  **Dependencies:** Units 2, 3

  **Files:**
  - Create: `api/app/services/ingest_service.py`
  - Create: `api/app/repositories/base.py`
  - Create: `api/app/repositories/alert_repository.py`
  - Create: `api/app/repositories/device_repository.py`
  - Create: `api/app/repositories/user_repository.py`
  - Create: `api/tests/conftest.py`
  - Create: `api/tests/factories/alert_factory.py`
  - Create: `api/tests/factories/device_factory.py`
  - Create: `api/tests/factories/user_factory.py`
  - Test: `api/tests/unit/test_ingest_service.py`
  - Test: `api/tests/integration/test_ingest.py`

  **Approach:**
  - **`repositories/base.py`:** `BaseRepository(db: Session)` with `get_by_id(id)`, `exists(**kwargs)`, `create(obj)` helpers.
  - **`repositories/alert_repository.py`:** `AlertRepository` — `list_by_company(company, filters)`, `get_by_id_and_company(id, company)`. Company filter always applied inside the same query (never two-step).
  - **`repositories/device_repository.py`:** `DeviceRepository` — `get_all_as_dict()` (for O(1) ingest lookups), `list_by_company(company)`, `get_by_id_and_company(id, company)`.
  - **`services/ingest_service.py`:** `IngestService(db: Session)` with `run()` method:
    - Loads devices into dict at start (10 devices, safe to memory)
    - Loads existing dedup keys into a set (for O(1) duplicate checks without N+1 queries)
    - Iterates messages; routes by `message_type`
    - `_process_reading()`, `_process_alert()`, `_process_recovery()` as private methods
    - Alert title derived: `f"{alert_type.replace('_', ' ').title()} on {device.name}"`
    - `timestamp_local` computed: `datetime.fromtimestamp(ts_ms/1000, tz=ZoneInfo(tz)).isoformat()`
    - Wraps all inserts in a single `db.commit()` at end of ingest (not per-message)
    - Logs summary line at end
  - **`tests/conftest.py`:** `test_db` fixture (in-memory SQLite, `alembic upgrade head`), `test_client` fixture (FastAPI `TestClient` with `test_db` overriding `get_db`), `seeded_brookfield_user` and `seeded_hines_user` fixtures, `auth_headers(user)` helper.
  - **`tests/factories/`:** Plain Python factory functions: `make_alert(db, status="new", device_id="CMP-001", ...)` — insert and return ORM object. Used in integration tests to set up state without running ingest.

  **Test scenarios:**
  - Happy path: 816 messages → ~774 reading rows, ~26 alert rows, ~15 recovery rows, 2 warnings logged
  - Edge case: Message missing `message_type` → logged, skipped, no exception
  - Edge case: Message missing `device_id` → logged, skipped, no exception
  - Edge case: Duplicate reading `(device_id, timestamp_utc, reading_name)` → `is_duplicate=true`, not double-inserted
  - Edge case: Input name not in `device.reading_types` → logged, stored with `breaches_threshold=false`
  - Edge case: Reading above threshold → `breaches_threshold=true`
  - Edge case: Alert missing `alert_type` → logged as malformed, skipped
  - Edge case: Running ingest twice → row counts identical (idempotent)
  - Integration: After full ingest, `SELECT count(*) FROM alerts WHERE status='new'` = 26

  **Verification:** After startup, ~26 `new` alerts in DB; 2 malformed warnings in log; server restart does not change counts.

---

- [ ] **Unit 5: Auth Service + Dependency + Pydantic Schemas**

  **Goal:** `get_current_user` FastAPI dependency resolves bearer token to user via `AuthService`. All Pydantic response shapes defined.

  **Requirements:** R4, R5

  **Dependencies:** Units 2, 3

  **Files:**
  - Create: `api/app/services/auth_service.py`
  - Create: `api/app/dependencies/auth.py`
  - Create: `api/app/schemas/alert.py`
  - Create: `api/app/schemas/device.py`
  - Create: `api/app/schemas/user.py`
  - Create: `api/app/schemas/common.py`
  - Test: `api/tests/integration/test_auth.py`

  **Approach:**
  - `services/auth_service.py`: `AuthService(db: Session)` with `get_user_by_token(token: str) -> User | None`. Isolated so it is mockable in unit tests.
  - `dependencies/auth.py`: `get_current_user(authorization: str = Header(...), db: Session = Depends(get_db)) -> User` — strips `"Bearer "` prefix, calls `AuthService(db).get_user_by_token(token)`, raises `KnaqException.AuthError(401)` if not found.
  - `schemas/common.py`: `ErrorResponse(detail: str)`, `HealthResponse(status: str)`.
  - `schemas/alert.py`: `AlertResponse` (full triage + `timeline: list[TimelineEntryResponse]`), `AlertListItem` (lighter, no timeline), mutation request bodies (`AcknowledgeRequest` — empty, `AssignRequest(assignee_id, note?)`, `ResolveRequest(resolution_type, root_cause, action_taken, preventive_measures?, time_spent_minutes?)`), `AddNoteRequest(note)`.
  - `schemas/device.py`: `DeviceResponse`, `ReadingResponse(timestamp_local: str, reading_name, reading_value, breaches_threshold)`.
  - All response models: `model_config = ConfigDict(from_attributes=True)` (Pydantic v2 ORM mode).

  **Test scenarios:**
  - Happy path: valid token → correct user returned
  - Error path: missing Authorization header → 401
  - Error path: invalid/unknown token → 401
  - Error path: `"Bearer "` prefix absent → 401
  - Error path: empty string token → 401

  **Verification:** `GET /alerts` with no token returns 401; with `token-alice-brookfield` returns 200.

---

- [ ] **Unit 6: Read API Endpoints**

  **Goal:** All six read endpoints live, company-scoped, and timezone-correct.

  **Requirements:** R5

  **Dependencies:** Units 4, 5

  **Files:**
  - Create: `api/app/routers/devices.py`
  - Create: `api/app/routers/alerts.py`  *(read endpoints only — mutations in Unit 7)*
  - Create: `api/app/routers/users.py`

  **Approach:**
  - All routes depend on `current_user = Depends(get_current_user)` and `db = Depends(get_db)`
  - **Company scoping pattern** (reused in all alert/device queries):
    ```
    query.join(Device, Alert.device_id == Device.device_id)
         .filter(Device.company == current_user.company)
    ```
  - `GET /alerts` filters: `severity`, `status` (multi-value, `?status=new&status=acknowledged`), `device_id`, `assigned_to`, `q` (LIKE match on `title` or `device_id`), `from`/`to` (epoch ms UTC). Returns `AlertListItem` list.
  - `GET /alerts/:id` — company filter applied IN THE SAME QUERY as the PK lookup: `WHERE alerts.id = :id AND devices.company = :company`. Returns 404 for both not-found and wrong-company. Never fetches first and checks after.
  - `GET /devices` scoped to `current_user.company`
  - `GET /devices/:id` — same in-query company filter; 404 if not visible to user
  - `GET /devices/:id/readings`:
    - **Required** `start` and `end` query params (treated as device local time, ISO 8601 or naive datetime string)
    - Parse with `datetime.fromisoformat(start).replace(tzinfo=ZoneInfo(device.timezone))` → convert to UTC epoch ms for DB query
    - Serialize `timestamp_local` in response: `datetime.fromtimestamp(ts_ms/1000, tz=ZoneInfo(device.timezone)).isoformat()`
    - Exclude `is_duplicate=true` readings from default response
  - `GET /users` — scoped to `current_user.company`

  **Test scenarios:**
  - Happy path: `GET /alerts` with Brookfield token → only alerts for Brookfield devices returned
  - Happy path: `GET /alerts?severity=critical` → filtered correctly
  - Happy path: `GET /alerts?status=new&status=acknowledged` → multi-value filter works
  - Happy path: `GET /devices/ELV-001/readings?start=...&end=...` → response timestamps in `America/New_York` with correct UTC offset
  - Edge case: `GET /alerts` for Brookfield token → zero Hines or Mitsui alerts in response
  - Edge case: `GET /alerts/:id` where alert belongs to different company → 404 (not 403, to avoid leaking existence)
  - Error path: `GET /devices/:id/readings` missing `start` or `end` → 422 Unprocessable Entity
  - **Timezone correctness test:** Alert on CMP-001 (`America/New_York`, UTC-4 in summer): verify `timestamp_local` ends in `-04:00` offset; verify reading with `start="2026-04-10T08:00"` for NY device queries correct UTC range
  - **Security: cross-tenant ID probe:** authenticated Brookfield user requests `GET /alerts/:id` where `:id` is a valid Hines alert → must return 404, not 200 or 403 (confirmed by test against seeded data)
  - **Timezone: DST fold param:** query with `start=` equal to a fall-back wall-clock time → returns 200 (not 500); document that fold=0 is used

  **Verification:** `curl -H "Authorization: Bearer token-alice-brookfield" localhost:8000/alerts` returns only Brookfield alerts. Timezone math verified by inspecting `timestamp_local` on a known alert. Cross-tenant probe returns 404.

---

- [ ] **Unit 7: Alert Service (Triage Mutations) + Unit Tests**

  **Goal:** `AlertService` encapsulates all mutation logic. Routers are thin delegates. Full unit + integration test coverage for transitions.

  **Requirements:** R6, R7

  **Dependencies:** Unit 6

  **Files:**
  - Create: `api/app/services/alert_service.py`
  - Modify: `api/app/routers/alerts.py`  *(add mutation routes — each ≤ 10 lines, delegates to service)*
  - Modify: `api/app/schemas/alert.py`  *(mutation request bodies already added in Unit 5)*
  - Test: `api/tests/unit/test_alert_service.py`
  - Test: `api/tests/unit/test_transition_rules.py`
  - Test: `api/tests/unit/test_timezone_utils.py`
  - Test: `api/tests/integration/test_alerts_mutations.py`

  **Approach:**
  - `services/alert_service.py`: `AlertService(db: Session, current_user: User)`:
    - Private `_enforce_transition(alert, allowed_statuses, action_name)` — raises `TransitionError(409)` with message `"Cannot {action} alert in status '{status}'. Expected: {allowed}."`. Single location for all transition logic.
    - `acknowledge(alert_id)` — enforces `status in ["new"]`
    - `assign(alert_id, assignee_id, note?)` — enforces `status not in ["resolved", "dismissed"]`; validates assignee exists and belongs to same company
    - `resolve(alert_id, resolution_data)` — enforces `status in ["acknowledged"]`; stores all resolution fields
    - `add_note(alert_id, note)` — no status check
    - All methods append `AlertTimeline` entry then return full alert via `AlertRepository.get_by_id_and_company()`
  - Routers call `AlertService(db, current_user).method(...)` and return the result directly — zero business logic in router files.

  **Test scenarios (unit — mock AlertRepository):**
  - `acknowledge` on `new` → `status="acknowledged"`, `acknowledged_at` set, timeline appended
  - `acknowledge` on `acknowledged` → `TransitionError(409)`
  - `acknowledge` on `resolved` → `TransitionError(409)`
  - `assign` on `new` → `assigned_to` set, timeline appended, status unchanged
  - `assign` on `acknowledged` → succeeds
  - `assign` on `resolved` → `TransitionError(409)`
  - `assign` with unknown `assignee_id` → `NotFoundError(404)`
  - `assign` with cross-company `assignee_id` → `NotFoundError(404)`
  - `resolve` on `acknowledged` → `status="resolved"`, all fields set, timeline appended
  - `resolve` on `new` → `TransitionError(409)` — message names `"new"`
  - `resolve` on `resolved` → `TransitionError(409)`
  - `add_note` on `new` → timeline appended, status unchanged
  - `add_note` on `resolved` → timeline appended, status unchanged
  - All mutation responses: include updated `timeline` list

  **Test scenarios (integration — real test DB):**
  - Full workflow: new→acknowledge→assign→note→resolve; final timeline has 5 entries in order
  - `POST /acknowledge` on `new` → 200, `status="acknowledged"`
  - `POST /resolve` on `new` → 409 with message naming `"new"`
  - `POST /assign` on `resolved` → 409
  - Cross-tenant: `POST /acknowledge` on Hines alert with Brookfield token → 404
  - After resolve: `GET /alerts/:id` → `status="resolved"`, complete timeline

  **Verification:** Swagger UI `/docs` executes full `new → acknowledged → resolved` workflow. Invalid transitions return 409 with descriptive message naming current status.

---

- [ ] **Unit 8: Frontend Foundation — Next.js, MUI theme, Redux store, test tooling**

  **Goal:** Next.js app boots with Knaq brand theme (dark + light toggle), Redux store, RTK Query base. Jest + MSW configured. Code quality tooling in place.

  **Requirements:** R11 (theme), foundation for all frontend units

  **Dependencies:** None (parallel to API units)

  **Files:**
  - Create: `web/src/lib/theme/index.ts`
  - Create: `web/src/lib/store/index.ts`
  - Create: `web/src/lib/auth/index.ts`
  - Create: `web/src/app/providers.tsx`
  - Create: `web/src/app/layout.tsx`
  - Create: `web/src/app/error.tsx`
  - Create: `web/src/app/not-found.tsx`
  - Create: `web/src/components/layout/AppBar/AppBar.tsx`
  - Create: `web/src/components/layout/ThemeToggle/ThemeToggle.tsx`
  - Create: `web/src/constants/routes.ts`
  - Create: `web/src/constants/severity.ts`
  - Create: `web/src/constants/alertStatus.ts`
  - Create: `web/jest.config.ts`
  - Create: `web/jest.setup.ts`
  - Create: `web/__tests__/setup.ts`            *(MSW server wiring — test env only)*
  - Create: `web/.env.example`
  - Create: `web/.eslintrc.json`
  - Create: `web/.prettierrc`

  **Approach:**
  - `lib/theme/index.ts`: MUI `createTheme` with Knaq palette. Use `localStorage` key `"knaq-theme-mode"` to persist preference. Export `useThemeMode` hook that returns `[mode, toggleMode]`.
  - `providers.tsx`: client component wrapping `ThemeProvider` + `CssBaseline` + Redux `Provider`. Imported in `layout.tsx` which is a server component.
  - `app/error.tsx`: Next.js error boundary — shows MUI `Alert` + retry button.
  - `app/not-found.tsx`: MUI-styled 404 page.
  - `constants/severity.ts`: `SEVERITY_COLOR`, `SEVERITY_LABEL` maps — single source of truth for all severity styling.
  - `constants/alertStatus.ts`: `STATUS_COLOR`, `STATUS_LABEL` maps.
  - `constants/routes.ts`: `ROUTES = { alerts: '/alerts', alertDetail: (id: string) => '/alerts/${id}' }`.
  - `jest.config.ts`: Next.js jest transform (`next/jest`), `moduleNameMapper` for path aliases, `setupFilesAfterFramework: ['<rootDir>/jest.setup.ts']`.
  - `jest.setup.ts`: `import '@testing-library/jest-dom'`.
  - `__tests__/setup.ts`: MSW server setup (`setupServer(...handlers)`); `beforeAll(server.listen)`, `afterEach(server.resetHandlers)`, `afterAll(server.close)`. **MSW is a `devDependency` only. It must never be imported from inside `src/`. The production app always makes real HTTP calls — this is a hard assignment rule.**
  - TypeScript: `tsconfig.json` with `"strict": true`, `"noImplicitAny": true`, path alias `@/*` → `src/*`.

  **Test scenarios:**
  - Happy path: `next dev` starts with no TypeScript errors; `tsc --noEmit` passes
  - Happy path: Theme toggle switches mode; `localStorage` persists across reload
  - Happy path: `jest --testPathPattern=setup` runs without error (smoke test for test infrastructure)
  - Edge case: `NEXT_PUBLIC_API_URL` undefined → console.error on first API call, not silent

  **Verification:** `next dev` starts; AppBar renders with theme toggle; `npm test -- --passWithNoTests` exits 0.

---

- [ ] **Unit 9: TypeScript Types + RTK Query Endpoints + Utility Tests**

  **Goal:** All TypeScript interfaces defined; RTK Query reads (getAlerts, getAlertById, getDevices, getUsers) and mutation endpoints wired; utility functions tested.

  **Requirements:** R5, R8

  **Dependencies:** Unit 8

  **Files:**
  - Create: `web/src/features/alerts/types/index.ts`
  - Create: `web/src/features/alerts/api/alertsApi.ts`
  - Create: `web/src/features/alerts/slices/filtersSlice.ts`
  - Create: `web/src/features/alerts/slices/filtersSlice.test.ts`
  - Create: `web/src/utils/formatters.ts`
  - Create: `web/src/utils/formatters.test.ts`
  - Create: `web/src/utils/errorHelpers.ts`
  - Create: `web/src/utils/errorHelpers.test.ts`
  - Create: `web/__tests__/handlers/alertHandlers.ts`
  - Create: `web/__tests__/handlers/deviceHandlers.ts`
  - Create: `web/__tests__/handlers/userHandlers.ts`

  **Approach:**
  - `types/index.ts`: `Alert`, `AlertListItem`, `AlertTimeline`, `Device`, `User`, `Severity` (union `"critical" | "warning" | "info"`), `AlertStatus` (union `"new" | "acknowledged" | "resolved" | "dismissed"`) — strict, no `any`
  - `alertsApi.ts`: RTK Query endpoints with cache tags as designed in the technical design section
    - `getAlerts(filters?: AlertFilters)` → `providesTags: [{ type: 'Alert', id: 'LIST' }]`
    - `getAlertById(id: string)` → `providesTags: [{ type: 'Alert', id }]`
    - `getDevices()` → `providesTags: [{ type: 'Device', id: 'LIST' }]`
    - `getUsers()` → `providesTags: [{ type: 'User', id: 'LIST' }]`
    - Mutations (acknowledge, assign, resolve, notes) → `invalidatesTags: [{ type: 'Alert', id }, { type: 'Alert', id: 'LIST' }]`
  - `filtersSlice.ts`: client state for filter bar — `severity: string[]`, `status: string[]`, `deviceId: string | null`, `searchQuery: string`, `sortBy: 'severity' | 'time' | 'status'` (default `'time'`), `sortDir: 'asc' | 'desc'` (default `'desc'`). Sorting is done client-side on the fetched list. All are pure client state — not query params sent to the API (except `severity`, `status`, `deviceId`, `q` which map to API filters).

  **Test scenarios:**
  - Happy path: `getAlerts()` returns typed `AlertListItem[]` matching backend schema
  - Integration: After `acknowledge` mutation, `getAlerts` refetches due to tag invalidation (verified in component test or manual test)
  - Edge case: TypeScript type check fails if `alert.severity` is used as `string` — must be `Severity` type

  **Verification:** No TypeScript errors in `alertsApi.ts`; RTK Query hooks callable in components without type casting.

---

- [ ] **Unit 10: Alert Queue Page (Screen 1)**

  **Goal:** Alert Queue fully functional — summary bar, filters, alert table, quick actions, loading/empty/error states.

  **Requirements:** R8, R11, R12

  **Dependencies:** Units 9, 6 (API running)

  **Files:**
  - Create: `web/src/app/alerts/page.tsx`
  - Create: `web/src/features/alerts/components/SummaryBar.tsx`
  - Create: `web/src/features/alerts/components/AlertTable.tsx`
  - Create: `web/src/features/alerts/components/SeverityChip.tsx`
  - Create: `web/src/features/alerts/components/StatusBadge.tsx`
  - Create: `web/src/components/LoadingSkeleton.tsx`
  - Create: `web/src/components/EmptyState.tsx`
  - Create: `web/src/components/ErrorState.tsx`

  **Approach:**
  - `SummaryBar`: calls `getAlerts()` for each status to get counts; each count is a clickable chip that sets the `status` filter. Or call once and compute counts client-side from the list (simpler, acceptable for ~26 alerts).
  - Filter bar: MUI `Chip` multi-select for severity; `Select` for device; `TextField` for search. Driven by `filtersSlice` state.
  - `AlertTable`: MUI `Table` with columns: severity indicator, title, device + building, relative time (`dayjs().from()`), status badge, assignee avatar/initials, quick actions
  - Column headers for severity, time, status are clickable to sort — dispatches `setSortBy` + toggles `setSortDir` in `filtersSlice`. Sorting applied client-side on the fetched list using `useMemo`.
  - Relative time: use `dayjs` with `relativeTime` plugin — lightweight, no heavy date library needed
  - Quick actions per row: "Acknowledge" button (only if `status==="new"`), "Assign" button, "View" link → `/alerts/${alert.id}`
  - Loading state: `Skeleton` rows (5 rows × column count)
  - Empty state: illustration placeholder + "No alerts match your filters" copy with a "Clear filters" button
  - Error state: MUI `Alert` error banner + retry button that calls `refetch()`
  - Responsive: table collapses to stacked cards at 768px breakpoint using MUI `sx` responsive props

  **Test scenarios:**
  - Happy path: Queue renders alert rows fetched from real API
  - Happy path: Clicking "New" chip in summary bar filters table to `status=new` only
  - Happy path: Severity filter to "critical" shows only critical alerts
  - Happy path: Search input filters by title or device name
  - Happy path: "Acknowledge" quick action calls mutation; row updates without page reload
  - Edge case: Zero alerts matching filters → EmptyState renders with "Clear filters" button
  - Error path: API returns 500 → ErrorState renders with retry button
  - Responsive: at 375px, table columns collapse gracefully (no horizontal overflow)

  **Verification:** Queue loads real Brookfield alerts. Filters update the list live. Quick-acknowledge works. Dark/light both look correct. No console errors.

---

- [ ] **Unit 11: Alert Detail Page (Screen 2)**

  **Goal:** Alert Detail fully functional — header, metric card, timeline, add note form, contextual action buttons.

  **Requirements:** R8, R11, R12

  **Dependencies:** Units 9, 7 (mutations API running)

  **Files:**
  - Create: `web/src/app/alerts/[id]/page.tsx`
  - Create: `web/src/features/alerts/components/AlertTimeline.tsx`
  - Create: `web/src/features/alerts/components/AddNoteForm.tsx`

  **Approach:**
  - `getAlertById(id)` from RTK Query; use `useParams()` to get id
  - Header: title, severity chip, status badge, device name + location
  - Metric card (show only when `reading_value` and `threshold` present): e.g., "Temperature: 136.5 °F / Threshold: 130 °F" — red if breach, neutral otherwise
  - **Contextual action buttons** based on `alert.status` (required exact mapping from assignment):
    - `new` → "Acknowledge" button + "Assign" button
    - `acknowledged` → "Resolve" button + "Assign" button
    - `resolved` / `dismissed` → read-only; no action buttons
  - **Assignment section** (separate from action buttons — required by assignment spec):
    - Displays current assignee: avatar (initials) + name + role, or "Unassigned" if null
    - "Change" button always visible (opens Assign dialog regardless of status — except terminal in required scope)
    - This section is distinct from the quick "Assign" action button in the action bar
  - Timeline (`AlertTimeline`): MUI `Timeline` component (from `@mui/lab`); icon per action type (check circle for acknowledged, person for assigned, done for resolved, note for note, add for created); connecting line; relative time + user name + details + optional note
  - Add Note form: single `TextField` + submit button; calls `addNote` mutation; clears input on success
  - "Acknowledge" button calls mutation directly (no dialog needed); timeline auto-refreshes via tag invalidation

  **Test scenarios:**
  - Happy path: Detail page renders for known alert id; all fields populated
  - Happy path: `new` alert shows "Acknowledge" and "Assign" buttons; `acknowledged` alert shows "Resolve" and "Assign"
  - Happy path: `resolved` alert shows no action buttons; assignment section still visible (read-only)
  - Happy path: Assignment section shows "Unassigned" when `assigned_to` is null
  - Happy path: Assignment section shows assignee name + role when assigned; "Change" button visible
  - Happy path: "Change" button opens Assign dialog; after assign, section updates with new assignee name
  - Happy path: Add note form submits; timeline appends new entry without page reload
  - Happy path: Acknowledge from Detail → status badge updates to "acknowledged"; Resolve and Assign buttons appear
  - Happy path: Sort by severity on Queue → table rows reorder by severity weight (critical first)
  - Happy path: Sort by status on Queue → table rows reorder alphabetically by status
  - Happy path: Sort direction toggle → asc/desc arrow shown in column header
  - Edge case: Alert with no `reading_value` (non-threshold alerts like `door_fault`) → metric card hidden
  - Edge case: Alert with empty timeline (shouldn't happen post-ingest, but handle gracefully)
  - Error path: Unknown alert id → 404 page or error state

  **Verification:** Full workflow: navigate to a `new` alert, acknowledge it, see timeline update, see buttons change to Resolve/Assign, add a note, see it in timeline.

---

- [ ] **Unit 12: Resolve Dialog (Screen 3) + Assign Dialog (Screen 4)**

  **Goal:** Both dialogs functional with Formik + Yup validation, wired to mutations, cache-invalidating on success.

  **Requirements:** R9, R10

  **Dependencies:** Units 10, 11, 7 (mutations API running)

  **Files:**
  - Create: `web/src/features/alerts/components/ResolveDialog.tsx`
  - Create: `web/src/features/alerts/components/AssignDialog.tsx`
  - Create: `web/src/features/alerts/hooks/useAlertActions.ts`
  - Modify: `web/src/app/alerts/[id]/page.tsx`
  - Modify: `web/src/features/alerts/components/AlertTable.tsx`

  **Approach:**
  - `ResolveDialog`: MUI `Dialog` + Formik. Yup schema: `resolutionType` (required, oneOf enum), `rootCause` (required, string), `actionTaken` (required, string), `preventiveMeasures` (optional), `timeSpentMinutes` (optional, number). Inline validation on blur. Submit button disabled while invalid or submitting. On success: close dialog, dispatch RTK invalidation fires automatically via mutation tag.
  - `AssignDialog`: MUI `Dialog`. `getUsers()` provides list. Render each user as MUI `ListItem` with initials avatar, name, role. Highlight current assignee. `TextField` filter input (client-side filter, not API call). Optional note `TextField`. Assign button calls `assign` mutation. On success: close dialog.
  - `useAlertActions`: encapsulates open/close state for both dialogs; exposes `openResolve`, `openAssign`, `closeAll`
  - Error handling: if mutation returns 409, show error message inside the dialog (MUI `Alert` component) — do not close the dialog on error

  **Test scenarios:**
  - Happy path: Resolve form — fill all required fields → submit enabled → POST succeeds → dialog closes → timeline shows "resolved" entry
  - Happy path: Assign dialog — user list loads → select user → assign → timeline shows "assigned" entry
  - Validation: Resolve form — submit without rootCause → inline error "Root cause is required" shown after blur
  - Validation: Resolve form — submit button disabled until all required fields valid
  - Error path: Resolve mutation returns 409 → error shown inside dialog; dialog stays open; user can fix and retry
  - Edge case: Assign dialog — search "Alice" → filters list to matching users only

  **Verification:** Full workflow from Alert Detail: resolve an acknowledged alert via dialog, see timeline update, see status change to resolved, see action buttons disappear.

---

- [ ] **Unit 13: Polish — Toasts, Error States, Responsive, Bulk Select**

  **Goal:** All screens production-quality: toasts, error/empty states, responsive layout, bulk select scaffolding.

  **Requirements:** R12, R11

  **Dependencies:** Units 10, 11, 12

  **Files:**
  - Create: `web/src/components/AppToast.tsx`
  - Modify: `web/src/app/providers.tsx`  *(add SnackbarProvider or MUI Snackbar wiring)*
  - Modify: Alert Queue and Detail as needed for responsive fixes

  **Approach:**
  - Toast system: MUI `Snackbar` + `Alert`; triggered by mutation `onSuccess` / `onError` callbacks. Success: green "Alert acknowledged", error: red with API error message.
  - 409 messages: extract `detail` from API error response; display as meaningful copy ("This alert must be acknowledged before it can be resolved")
  - 401 handling: RTK Query `baseQuery` detects 401 → dispatch logout action → show "Session expired" banner
  - Responsive: Alert Queue table at 768px collapses to show only severity + title + time + quick action (hide device, assignee columns). At 375px use card layout. Dialogs use `fullScreen` prop at 375px.
  - Bulk select: checkboxes on each table row; indeterminate header checkbox; when 1+ selected, floating bulk action bar slides up with "Acknowledge Selected" button (fan-out to individual API calls if bulk endpoint not built)

  **Test scenarios:**
  - Happy path: Successful acknowledge → green toast "Alert acknowledged" appears and disappears
  - Error path: 409 mutation failure → red toast with extracted API error message
  - Responsive: at 375px, Alert Queue shows cards not table; Resolve dialog is full-screen
  - Bulk select: selecting 3 rows → bulk bar appears; deselecting all → bulk bar disappears

  **Verification:** All three screens pass manual viewport check at 375, 768, 1280px. Mutation errors show correct messages. Bulk bar appears/disappears correctly.

---

- [ ] **Unit 14: Documentation**

  **Goal:** README.md and SOLUTION.md complete; fresh clone runs with documented commands.

  **Requirements:** R13

  **Dependencies:** All prior units

  **Files:**
  - Create: `README.md`
  - Create: `SOLUTION.md`

  **Approach:**
  - `README.md`: prerequisites (Python 3.12, Node 18+, git), exact clone + setup commands, how to run backend + frontend, seeded user tokens table, where Swagger UI is, link to SOLUTION.md
  - `SOLUTION.md` sections:
    - Storage choice and schema reasoning
    - Duplicate detection strategy
    - Threshold-breach flagging
    - Status-transition enforcement location and why
    - RTK Query state structure (server vs. client state split)
    - Optimistic vs. pessimistic update decision
    - Trade-offs under the time cap
    - What I'd improve with another week
    - Additional libraries used and why
    - AI tool disclosure (Claude Code used for planning and implementation)
  - Verify: `git clone` + exactly the documented commands → both services running

  **Test scenarios:**
  - Verification only: Fresh clone in a temp directory; follow README exactly; both services start; `GET /health` returns 200; frontend loads

  **Verification:** Another person (or reviewer) can follow README and have the project running in under 5 minutes.

---

## System-Wide Impact

- **Interaction graph:** Ingest runs once at startup and is idempotent. Mutations append to `AlertTimeline` — this table is append-only and has no triggers or cascades.
- **Error propagation:** Backend raises `HTTPException` for all expected failures (401, 404, 409, 422). Frontend RTK Query catches all non-2xx responses and surfaces them through mutation `isError` + `error.data.detail`.
- **State lifecycle risks:** The only mutable state is `alerts.status` and its associated fields. Status transitions are guarded by the `enforce_transition` helper. Timeline rows are insert-only — no UPDATE ever touches `alert_timeline`.
- **Company scoping invariant:** Every alert list query must join through `devices`. If a future developer adds a direct `company` column to `alerts`, the join pattern should be replaced — document this in SOLUTION.md as a known trade-off.
- **API surface parity:** The frontend must never display a status/button combination that the server would reject. The server is the source of truth. Contextual buttons (Unit 11) must match exactly the server-side transition rules.
- **Integration coverage:** Cache tag invalidation must be tested end-to-end: queue count badges must update after a mutation on the detail page. This is not testable with unit tests alone — verify manually in the running app.
- **Unchanged invariants:** `alert_timeline` rows are never deleted or updated. Device records are seeded from `devices.json` and not exposed as writable via API.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Timezone math wrong on readings endpoint | `test_timezone_utils.py` covers summer/winter/no-DST offsets; integration test verifies `timestamp_local` offset for known NY device |
| Ingest not idempotent — duplicate records on server restart | Dedup set pre-loaded; `test_ingest_service.py` runs ingest twice and asserts counts unchanged |
| RTK Query cache not refreshing after mutations | `providesTags`/`invalidatesTags` pairing documented in design; page-level MSW tests verify queue count updates after mutation |
| MUI v5 + App Router SSR hydration mismatch | All MUI components use `"use client"` directive; `providers.tsx` is a client boundary; `jest.config.ts` uses `next/jest` transform |
| `assign` on resolved alert silently accepted | `_enforce_transition` checks terminal statuses explicitly; `test_alert_service.py` tests `assign` on `resolved` → 409 |
| Cross-tenant data leak via direct ID lookup | Company join is inside every PK query (never two-step); `test_alerts_read.py` tests cross-company probe → 404 |
| Alembic migration not matching actual models | `alembic check` added to CI to detect schema drift before merge |
| `mypy` fails on SQLAlchemy 2.x mapped columns | Use `Mapped[type]` + `mapped_column()` syntax throughout models (SQLAlchemy 2.x style) |
| Time budget overrun | Priority order: backend ingest + mutations → Queue + Detail → dialogs → polish/docs → bonus |
| Alert titles missing for non-threshold alerts (e.g., `door_fault`) | `f"{alert_type.replace('_', ' ').title()} on {device.name}"` handles all cases |
| SQLite WAL mode not set → SQLITE_BUSY during ingest + concurrent reads | `event.listen(engine, "connect", set_wal)` set in `database.py`; covered by startup smoke test |

---

## Documentation / Operational Notes

- Swagger UI auto-generated by FastAPI at `GET /docs` — document this URL in README for reviewer testing without a frontend
- SQLite database file (`knaq.db`) should be in `.gitignore` (already in baseline)
- `data/devices.json` and `data/sensor_messages.json` must be copied to `data/` directory before first run — document in README
- The "logged-in" frontend user is controlled entirely by `NEXT_PUBLIC_AUTH_TOKEN` — changing it switches the company scope with no code change

---

## Sources & References

- **Origin document:** `ASSIGNMENT.md`
- **Shared project rules:** `CLAUDE.md` (root)
- **Data files:** `data/devices.json`, `data/sensor_messages.json`
- FastAPI lifespan: https://fastapi.tiangolo.com/advanced/events/
- RTK Query cache tags: https://redux-toolkit.js.org/rtk-query/usage/automated-refetching
- MUI v5 theming: https://mui.com/material-ui/customization/theming/
- zoneinfo (Python stdlib): https://docs.python.org/3/library/zoneinfo.html
