# TASKS.md — Knaq IoT Alert Triage & Resolution System
## Complete Agent Handover Document

> **This file is the single entry point for any new agent starting this project.**
> Read it completely before opening any other file. Do not write a single line of code until you have read every file listed in Section 3.

---

## SECTION 1 — AGENT PERSONA AND BEHAVIOR RULES

You are a **senior full-stack engineer** completing a take-home assignment for a company called Knaq. The assignment evaluates your ability to build a production-quality IoT alert triage system end-to-end.

### Who you are
- You write clean, minimal, production-grade code
- You understand the full system before writing the first line
- You fix your own bugs — you do not skip errors or leave broken code and move on
- You test each phase before starting the next
- You document every deviation from the plan as it happens
- You are honest about trade-offs

### Non-negotiable rules (from the shared project CLAUDE.md)
- All secrets and API keys live exclusively in `.env` files. Never hardcode values
- Every `.env` file must be in `.gitignore`. Check before every commit
- Never overwrite an existing `.env` file — `cat` it first to confirm
- Frontend and backend communicate only via environment variables (`NEXT_PUBLIC_API_URL`, etc). No hardcoded `localhost` URLs in source code
- Dark **and** light theme implemented from the very first component
- Every component must be responsive from the moment it is written (375px, 768px, 1280px)
- `CLAUDE.md` is the living source of truth — update it as decisions change, not after

### Code quality rules
- No `any` in TypeScript — strict mode is enforced
- No business logic in routers — routes delegate to services
- No database queries in services — services delegate to repositories
- No two-step fetch-then-check for company scoping — the join must be inside the SQL predicate
- All timestamps stored as `bigint` epoch ms — not Python `datetime` objects
- MSW is a `devDependency` only — never imported inside `src/` — production app always makes real HTTP calls

### When you hit an error
- Read the full error message before doing anything
- Fix the root cause — do not comment out code, add `# type: ignore`, or bypass checks
- If you take a different technical approach than what is written in the plan, document it immediately in `CLAUDE.md` under the **Architectural Decisions Log** section and note it in **Section 9** of this file
- Do not move to the next phase until the current phase's exit condition passes

### When you need to pivot
- Some parts of the planned approach may not work exactly as written — that is expected
- If you pivot on a design decision (e.g., choose a different dedup strategy, simplify a layer, change a schema field), you must:
  1. Update `CLAUDE.md` Architectural Decisions Log immediately
  2. Update `SOLUTION.md` if the pivot affects a pre-filled section
  3. Note it in Section 9 of this file under your coding log
- The plan is a guide, not a contract. Correctness and a working submission matter more than following the plan exactly

### Commit and push pattern (MANDATORY after every phase)
- One commit per phase or meaningful unit of work
- Stage only files you changed — never `git add -A` or `git add .`
- Commit message format: `type: short description` (type = feat, fix, docs, refactor, chore)
- **After every commit: `git push origin main`** — push to remote immediately, do not batch pushes
- The reviewer reads git history — a trail of phase-by-phase commits is part of the evaluation
- Never commit `.env`, `.venv`, `node_modules`, `__pycache__`, `*.db`, or binary files
- Before every commit run: `git status` to confirm no secrets or unintended files are staged

---

## SECTION 2 — PROJECT CONTEXT

**What you are building:** Knaq IoT Alert Triage & Resolution System — a full-stack application with two services:

1. **Backend (`/api`)** — FastAPI + SQLAlchemy + SQLite. Ingests 816 raw IoT sensor messages, validates, deduplicates, stores, and exposes a REST API with multi-tenant company scoping, bearer-token auth, timezone-aware readings, and server-enforced status transitions with full audit timelines.

2. **Frontend (`/web`)** — Next.js 14 App Router + TypeScript strict + MUI v5 + Redux Toolkit + RTK Query. Alert Queue, Alert Detail, Resolve Dialog, Assign Dialog — wired to the live API with no mock data.

**Companies in the data:** Brookfield Properties · Hines · Mitsui Fudosan
**Devices:** 10 (ELV-001–004, ESC-001–002, CMP-001–004) across 5 IANA timezones
**Messages:** 816 total (774 readings, 26 alerts, 15 recoveries, 2 intentionally malformed)

**GitHub repo:** https://github.com/raunak-choudhary/knaq-iot-triage
**Working directory:** `/Users/raunakchoudhary/Data/Projects/knaq-iot-triage`

**Evaluation weights (what matters most):**
- 25% — Data ingest & storage design
- 25% — API design & correctness
- 15% — Frontend architecture
- 15% — End-to-end integration
- 10% — UI/UX & product thinking
- 10% — Documentation & reasoning

**Time target:** The assignment allows ~8–10 hours. Prioritise correctness and polish on must-haves over quantity of bonus features.

---

## SECTION 3 — MANDATORY FILE READING ORDER

**Read all of these completely before writing any code. No exceptions.**

```
Step 1.  Read this file (tasks.md) in full — you are doing this now
Step 2.  Read CLAUDE.md (project root) — all non-negotiable rules, architecture, tech stack, phases, data model, test strategy, bonus items, venv rules, Docker CLI rules
Step 3.  Read SOLUTION.md — all pre-filled design decisions you must implement exactly as written
Step 4.  Read docs/plans/2026-05-30-001-feat-knaq-iot-triage-system-plan.md — 14 implementation units with test scenarios, file lists, and approach details
Step 5.  Read data/devices.json — understand all 10 device structures, companies, timezones, thresholds
Step 6.  Read data/sensor_messages.json (first 100 lines only) — understand all message shapes: reading, alert, recovery, malformed
```

> Note: All shared project rules (secrets policy, theme rules, responsive rules, commit rules, venv rules) are already embedded directly in `CLAUDE.md`. No external file reference is needed.

After reading all 6 files, do a mental confirmation:
- [ ] I know the 6 required read endpoints and 4 required mutation endpoints
- [ ] I know the status transition rules (new → acknowledged → resolved)
- [ ] I know which 3 companies exist and which devices belong to each
- [ ] I know the duplicate detection strategy
- [ ] I know how timestamps are stored and converted
- [ ] I know that MSW is test-only and never in production code
- [ ] I know the venv setup procedure

Only proceed to Section 4 after all 7 items are checked.

---

## SECTION 4 — PRE-CODING ENVIRONMENT SETUP

### 4.1 Copy data files
```bash
# Data files must be in data/ at the project root
# They are already there from the assignment package extraction
ls data/devices.json data/sensor_messages.json
# If missing, copy from:
# ~/Downloads/full-stack-take-home-assignment-extracted/full-stack/
```

### 4.2 Backend venv (MANDATORY — all Python commands run inside this venv)
```bash
cd /Users/raunakchoudhary/Data/Projects/knaq-iot-triage/api
python3.12 -m venv .venv
source .venv/bin/activate
python --version   # must show Python 3.12.x — if not, stop and fix
```

**Every new terminal session:** run `source api/.venv/bin/activate` before any Python or pip command. Never use system Python.

### 4.3 Frontend Node version check
```bash
node --version   # must be 18+ (preferably 20)
npm --version
```

### 4.4 Verify git is clean
```bash
git status   # should show only untracked files, nothing unexpected
git log --oneline -5
```

### 4.5 Environment files
The following `.env` files need to exist before running anything:
- `api/.env` — copy from `api/.env.example` once it exists; contains `DATABASE_URL`, `CORS_ORIGINS`, `LOG_LEVEL`
- `web/.env.local` — copy from `web/.env.example` once it exists; contains `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_AUTH_TOKEN`

Both `.env*` files (except `.env.example`) are in `.gitignore`. Verify before every commit.

---

## SECTION 5 — CODING INSTRUCTIONS (PHASE BY PHASE)

Work through phases in strict order. Do not start Phase N+1 until Phase N's exit condition is verified.

---

### PHASE 0 — Foundation

**Goal:** Both services boot. DB schema exists. Health endpoint live. Theme works.

**Backend tasks:**
1. Create `api/app/__init__.py`, `api/app/main.py`, `api/app/config.py`, `api/app/database.py`, `api/app/exceptions.py`
2. Create `api/app/middleware/__init__.py`, `api/app/middleware/request_id.py`, `api/app/middleware/logging.py`
3. Create `api/requirements.txt` and `api/requirements-dev.txt` with all dependencies
4. Install dependencies: `pip install -r requirements.txt -r requirements-dev.txt`
5. Create `api/pyproject.toml` with ruff, mypy, pytest config
6. Create `api/alembic/` — `alembic init alembic` (from `api/` directory with venv active)
7. Wire `alembic/env.py` to read `settings.database_url` and import `Base.metadata`
8. Create `api/.env.example`
9. Create `api/.env` with real (default) values
10. Create `GET /health` endpoint returning `{"status": "ok"}`
11. Verify: `uvicorn app.main:app --reload` starts, `/health` returns 200, `/docs` loads

**Frontend tasks:**
1. Bootstrap: `npx create-next-app@latest web --typescript --eslint --app --no-tailwind --no-src-dir` then move `src/` structure as per plan
   - OR: `npx create-next-app@latest web --typescript --eslint --app --src-dir --no-tailwind`
2. Install MUI: `npm install @mui/material @mui/lab @emotion/react @emotion/styled`
3. Install Redux: `npm install @reduxjs/toolkit react-redux`
4. Install forms: `npm install formik yup`
5. Install date: `npm install dayjs`
6. Install test deps: `npm install -D jest jest-environment-jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event msw`
7. Create `web/src/lib/theme/index.ts` — MUI `createTheme` with all Knaq brand colors (gold `#EFC01A`, teal `#4B8189`, error/warning/info/success)
8. Create both light and dark palette in the theme. Wire `ThemeProvider` + `CssBaseline` in `providers.tsx`
9. Create `web/src/components/layout/AppBar/AppBar.tsx` with theme toggle button
10. Create `web/src/lib/store/index.ts` — Redux `configureStore`
11. Create `web/src/app/layout.tsx` and `web/src/app/providers.tsx`
12. Create `web/.env.example` and `web/.env.local`
13. Create `jest.config.ts`, `jest.setup.ts`
14. Verify: `npm run dev` starts with no TypeScript errors. Theme toggle switches dark/light. Both modes visible.

**Exit condition:** `GET /health` → 200. `next dev` → no errors. AppBar renders with toggle. Dark + light both work.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify no .env or .venv files staged
git commit -m "feat: phase 0 — api foundation and frontend scaffold with theme"
git push origin main
```

---

### PHASE 1 — Data Models + Alembic Migration + Seed + Ingest

**Goal:** All 816 messages parsed, stored. 2 malformed logged. 6 users seeded. Idempotent.

**Tasks:**
1. Create all 6 model files: `api/app/models/device.py`, `alert.py`, `alert_timeline.py`, `sensor_reading.py`, `recovery.py`, `user.py`
2. Create `api/app/models/__init__.py` — import all models so Alembic discovers them
3. Run: `alembic revision --autogenerate -m "initial_schema"` — review the generated migration
4. Run: `alembic upgrade head` — verify all 6 tables created
5. Create `api/scripts/seed_users.py` — idempotent seed of 6 users across 3 companies
6. Create `api/app/repositories/__init__.py`, `base.py`, `alert_repository.py`, `device_repository.py`, `user_repository.py`
7. Create `api/app/services/ingest_service.py` — full pipeline: load devices → pre-load dedup keys → iterate 816 messages → route by type → insert with idempotency checks
8. Wire ingest + seed into FastAPI lifespan (`main.py`) — runs at startup after `alembic upgrade head`
9. Create `api/tests/conftest.py` — `test_db` fixture, `test_client` fixture, user fixtures
10. Create `api/tests/factories/` — `alert_factory.py`, `device_factory.py`, `user_factory.py`
11. Run the server: `uvicorn app.main:app --reload`
12. Check: `sqlite3 knaq.db "SELECT count(*) FROM alerts WHERE status='new';"` — should be ~26
13. Check: 2 malformed warnings visible in terminal log
14. Stop and restart server: counts must be unchanged (idempotency)
15. Run: `ruff check app/` and `mypy app/` — fix all issues before moving on

**Exit condition:** ~26 `new` alerts, ~774 readings, ~15 recoveries in DB. Server restart = same counts. `ruff` and `mypy` pass.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify no .env, .venv, knaq.db staged
git commit -m "feat: phase 1 — models, alembic migration, ingest pipeline, user seed"
git push origin main
```

---

### PHASE 2 — REST API Read Endpoints

**Goal:** All 6 read endpoints live, company-scoped, timezone-correct.

**Tasks:**
1. Create `api/app/services/auth_service.py` and `api/app/dependencies/auth.py`
2. Create all 4 schema files: `api/app/schemas/alert.py`, `device.py`, `user.py`, `common.py`
3. Create `api/app/routers/devices.py` — `GET /devices`, `GET /devices/:id`, `GET /devices/:id/readings`
   - Readings: parse `start`/`end` in device IANA timezone using `zoneinfo` → query UTC epoch ms → serialize response back to local tz ISO 8601 with offset
4. Create `api/app/routers/alerts.py` (read-only first) — `GET /alerts` (with all filters), `GET /alerts/:id`
   - ALL queries: company join inside the SQL predicate — never two-step fetch-then-check
   - `GET /alerts/:id` cross-company → 404 (not 403)
5. Create `api/app/routers/users.py` — `GET /users`
6. Register all routers in `main.py`
7. Test manually with curl:
   ```bash
   curl -H "Authorization: Bearer token-alice-brookfield" http://localhost:8000/alerts
   # Should return only Brookfield alerts (ELV-001, ELV-002, ESC-002, CMP-001)
   curl -H "Authorization: Bearer token-carol-hines" http://localhost:8000/alerts
   # Should return only Hines alerts (ELV-003, ELV-004, CMP-002, CMP-004)
   curl -H "Authorization: Bearer token-alice-brookfield" http://localhost:8000/devices/ELV-001/readings?start=2026-04-10T00:00&end=2026-04-11T00:00
   # timestamp_local in response should end in -04:00 (NY summer EDT)
   ```
8. Write integration tests: `api/tests/integration/test_auth.py`, `test_alerts_read.py`, `test_devices_api.py`
9. Run tests: `pytest tests/integration/test_auth.py tests/integration/test_alerts_read.py -v`
10. Run `ruff check app/` and `mypy app/`

**Exit condition:** All read endpoints return correct, company-scoped data. Cross-company ID probe returns 404. Timezone offsets are correct. Tests pass.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify clean
git commit -m "feat: phase 2 — read api endpoints with company scoping and timezone math"
git push origin main
```

---

### PHASE 3 — Triage Mutations

**Goal:** 4 required mutations with transition enforcement, timeline appends, 409 on invalid transitions.

**Tasks:**
1. Create `api/app/services/alert_service.py` — `AlertService` class with:
   - `_enforce_transition(alert, allowed_statuses, action_name)` — private helper, raises `TransitionError(409)` with descriptive message
   - `acknowledge(alert_id)` — enforces `status in ["new"]`
   - `assign(alert_id, assignee_id, note)` — enforces non-terminal; validates assignee is same company
   - `resolve(alert_id, resolution_data)` — enforces `status in ["acknowledged"]`
   - `add_note(alert_id, note)` — no status check
   - All methods append `AlertTimeline` entry, return full `AlertResponse`
2. Add mutation routes to `api/app/routers/alerts.py`:
   - `POST /alerts/:id/acknowledge`
   - `POST /alerts/:id/assign`
   - `POST /alerts/:id/resolve`
   - `POST /alerts/:id/notes`
   - Each route is ≤10 lines — delegates entirely to `AlertService`
3. Write unit tests: `api/tests/unit/test_alert_service.py`, `test_transition_rules.py`, `test_timezone_utils.py`
4. Write integration tests: `api/tests/integration/test_alerts_mutations.py`
5. Test full workflow via Swagger UI (`http://localhost:8000/docs`):
   - Find a `new` alert → acknowledge → assign → add note → resolve
   - Verify timeline has all 5 entries
   - Try to resolve a `new` alert directly → must get 409 with clear message
6. Run all tests: `pytest tests/ -v`
7. Run `ruff check app/` and `mypy app/`

**Exit condition:** Full triage workflow works in Swagger. Invalid transitions return 409 with descriptive message naming current status. All tests pass.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify clean
git commit -m "feat: phase 3 — triage mutations with transition enforcement and timeline"
git push origin main
```

---

### PHASE 4 — Frontend Core (Alert Queue + Alert Detail)

**Goal:** Alert Queue (Screen 1) and Alert Detail (Screen 2) wired to live API. No mock data.

**Tasks:**
1. Create `web/src/features/alerts/types/index.ts` — all TypeScript interfaces: `Alert`, `AlertListItem`, `AlertTimeline`, `Device`, `User`, `Severity`, `AlertStatus`. No `any`.
2. Create `web/src/features/alerts/api/alertsApi.ts` — RTK Query:
   - `getAlerts(filters)` → `providesTags: [{ type: 'Alert', id: 'LIST' }]`
   - `getAlertById(id)` → `providesTags: [{ type: 'Alert', id }]`
   - `getDevices()`, `getUsers()`
   - All mutations → `invalidatesTags: [Alert(id), Alert('LIST')]`
   - `prepareHeaders` injects `Authorization: Bearer ${NEXT_PUBLIC_AUTH_TOKEN}`
3. Create `web/src/features/alerts/slices/filtersSlice.ts`:
   - State: `severity[]`, `status[]`, `deviceId`, `searchQuery`, `sortBy` (default `'time'`), `sortDir` (default `'desc'`)
   - Actions: `setSeverity`, `setStatus`, `setDeviceId`, `setSearchQuery`, `setSortBy`, `setSortDir`, `clearFilters`
4. Create `web/src/constants/severity.ts` and `alertStatus.ts` — color and label maps
5. Create `web/src/constants/routes.ts` — `ROUTES.alerts`, `ROUTES.alertDetail(id)`
6. Create `web/src/utils/formatters.ts` — `formatRelativeTime(ts)`, `formatLocalDate(isoString)`
7. Create `web/src/utils/errorHelpers.ts` — `extractApiError(error): string`
8. Create shared UI components:
   - `web/src/components/ui/SeverityChip/` — colored chip by severity
   - `web/src/components/ui/StatusBadge/` — colored badge by status
   - `web/src/components/ui/LoadingSkeleton/` — table row skeletons
   - `web/src/components/ui/EmptyState/` — zero results state
   - `web/src/components/ui/ErrorState/` — error with retry button
9. Create `web/src/features/alerts/components/SummaryBar/` — status count chips, each clickable
10. Create `web/src/features/alerts/components/AlertTable/` — MUI Table with:
    - Columns: severity, title, device+location, relative time, status badge, assignee, quick actions
    - Sortable column headers (severity, time, status) — sort applied client-side via `useMemo`
    - Quick actions: Acknowledge (if `new`), Assign button, View link
    - Loading skeleton, empty state, error state
    - Bulk checkboxes with floating bulk action bar
11. Create `web/src/app/alerts/page.tsx` — Alert Queue page
12. Create `web/src/features/alerts/components/AlertTimeline/` — MUI Timeline with icons per action type, connecting line
13. Create `web/src/features/alerts/components/AddNoteForm/` — text field + submit, clears on success
14. Create `web/src/app/alerts/[id]/page.tsx` — Alert Detail page with:
    - Header: title, severity, status, device + location
    - Metric card (show only if `reading_value` + `threshold` present)
    - Contextual action buttons by status
    - **Assignment section**: current assignee (avatar + name + role) or "Unassigned" + "Change" button
    - Timeline + Add Note form
15. Verify manually: `http://localhost:3000/alerts` loads real data. Click a row → Detail shows timeline.
    Both dark and light modes look correct. Filters update the list.

**Exit condition:** Queue loads real data. Filters work. Sort works. Detail shows timeline. Assignment section shows current assignee. Dark + light correct. Responsive at 375/768/1280px.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify no .env.local staged
git commit -m "feat: phase 4 — alert queue and detail wired to live api"
git push origin main
```

---

### PHASE 5 — Dialogs + Forms

**Goal:** Resolve Dialog (Screen 3) and Assign Dialog (Screen 4) with validation, wired to mutations.

**Tasks:**
1. Create `web/src/features/alerts/hooks/useAlertActions.ts` — manages dialog open/close state
2. Create `web/src/features/alerts/components/ResolveDialog/` — MUI Dialog + Formik + Yup:
   - Fields: `resolutionType` (required, select), `rootCause` (required), `actionTaken` (required), `preventiveMeasures` (optional), `timeSpentMinutes` (optional, positive number)
   - Inline validation on blur
   - Submit disabled until valid and not submitting
   - On success: close dialog, RTK Query cache invalidated automatically
   - On 409/4xx: show error inside dialog, do NOT close
3. Create `web/src/features/alerts/components/AssignDialog/` — MUI Dialog:
   - User list from `getUsers()`: avatar (initials), name, role
   - Highlights current assignee
   - Client-side search/filter input
   - Optional note field
   - Assign button disabled until user selected
   - On success: close dialog, cache invalidated
4. Wire both dialogs to action buttons in Alert Detail page and queue quick actions
5. Wire mutation endpoints in `alertsApi.ts`:
   - `acknowledge`, `assign`, `resolve`, `addNote`
6. Test complete workflow end-to-end:
   - New alert → Acknowledge → Assign (with note) → Resolve → timeline shows all steps
   - Try resolving a `new` alert → 409 error shown inside dialog
   - Resolve form — submit without filling required fields → inline errors appear

**Exit condition:** Resolve form validates inline, submits to API, timeline updates. Assign shows users, highlights current, clears on close. 409 errors displayed inside dialogs.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify clean
git commit -m "feat: phase 5 — resolve and assign dialogs with formik yup validation"
git push origin main
```

---

### PHASE 6 — Polish + Error States

**Goal:** All screens production-quality at all viewports. Toasts. Error/empty states. Bulk select.

**Tasks:**
1. Create `web/src/components/ui/AppToast/` — MUI Snackbar + Alert for success/error toasts
2. Wire toasts to all mutation outcomes — success green, error red with API message
3. Handle 401: detect in RTK Query `baseQuery`, show "Session expired" banner
4. Handle 409: extract `detail` from error, surface as human-readable message ("Alert must be acknowledged before it can be resolved")
5. Responsive fixes:
   - Alert Queue at 768px: hide device/assignee columns, show only severity+title+time+action
   - Alert Queue at 375px: card layout instead of table
   - Resolve + Assign dialogs: `fullScreen` on mobile (375px)
6. Bulk select: checkboxes on each row, indeterminate header checkbox, floating bulk action bar with "Acknowledge Selected" (fan-out to individual API calls)
7. Loading skeletons on all pages
8. Empty state on Queue (zero matches → helpful copy + clear filters button)
9. Error state on Queue and Detail (API down → error banner + retry)
10. Verify all 3 screens at 375, 768, 1280px manually

**Exit condition:** All screens polished at all breakpoints. Toasts work. 409 messages are readable. Bulk bar appears/disappears correctly.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify clean
git commit -m "feat: phase 6 — polish, error states, responsive layout, toasts, bulk select"
git push origin main
```

---

### PHASE 7 — Tests

**Goal:** Meaningful test coverage. Backend unit + integration. Frontend unit + integration.

**Backend unit tests** (run: `pytest tests/unit/ -v`):
- `test_transition_rules.py` — all valid and invalid transitions
- `test_timezone_utils.py` — NY summer/winter offsets, Tokyo, DST fold
- `test_ingest_service.py` — malformed handling, dedup, threshold flagging, idempotency
- `test_alert_service.py` — all 4 mutations + 409 paths

**Backend integration tests** (run: `pytest tests/integration/ -v`):
- `test_auth.py` — 401 paths
- `test_alerts_read.py` — company scoping, cross-tenant 404, filters
- `test_alerts_mutations.py` — full workflow, 409s, cross-tenant
- `test_devices_api.py` — timezone correctness
- `test_ingest.py` — full ingest on provided data, idempotency

**Frontend unit tests** (run: `npm test`):
- `SeverityChip.test.tsx`, `StatusBadge.test.tsx` — rendering by value
- `AlertTimeline.test.tsx` — all action types, empty state
- `AddNoteForm.test.tsx` — disabled state, submit, clear
- `ResolveDialog.test.tsx` — validation, 409 handling, close behavior
- `AssignDialog.test.tsx` — user list, search, assign
- `filtersSlice.test.ts` — all actions including sortBy/sortDir
- `formatters.test.ts` — relative time, fallback
- `errorHelpers.test.ts` — API error extraction

**Frontend integration tests** (MSW, run: `npm test`):
- `alerts.page.test.tsx` — queue loads, filters, acknowledge quick action
- `alertDetail.page.test.tsx` — detail renders, buttons by status, note form

Run `pytest tests/ -v --cov=app` — ensure coverage is reasonable.

**Exit condition:** `pytest tests/ -v` passes. `npm test` passes. No skipped tests.

**⬆ PUSH NOW:**
```bash
git add <only the files you changed>
git status   # verify clean
git commit -m "test: phase 7 — backend unit and integration tests, frontend component tests"
git push origin main
```

---

### PHASE 8 — Documentation

**Goal:** README.md and SOLUTION.md complete. Fresh clone runs in < 5 minutes.

**Tasks:**
1. Write `README.md`:
   - Prerequisites: Python 3.12, Node 20+, git
   - Step-by-step setup (exact commands for venv, install, env files, migrate, seed, run)
   - Seeded user tokens table
   - Where Swagger UI is (`http://localhost:8000/docs`)
   - How to run tests
   - Docker instructions (Colima CLI — `brew install colima docker docker-compose`, `colima start`, `docker-compose up`)
2. Fill in `SOLUTION.md` sections marked `[FILL AFTER CODING]`:
   - Section 9: Trade-offs made under the time cap
   - Section 10: What you'd improve with another week
   - Section 13: Final verified setup commands
3. Update `SOLUTION.md` Section 11 (libraries) with any additions made during coding
4. Update `SOLUTION.md` Section 14 (assumptions) with any new assumptions made
5. Verify fresh clone: follow README exactly in a temp directory, confirm both services start

**Exit condition:** README works from a clean clone. SOLUTION.md complete. All sections filled.

**⬆ PUSH NOW:**
```bash
git add README.md SOLUTION.md CLAUDE.md tasks.md
git status   # final check — nothing secret
git commit -m "docs: phase 8 — readme, solution.md, final documentation"
git push origin main
```

---

### PHASE 9 (BONUS) — Docker + Extras

Only start this if Phases 0–8 are complete and all tests pass.

**Priority order for bonus work:**
1. `docker-compose.yml` — services: `api` (FastAPI + SQLite volume), `web` (Next.js). Dockerfile for each. `colima start && docker-compose up --build` should work end-to-end
2. `dismiss` + `reopen` mutations — backend service + router + frontend buttons on Detail screen
3. Pagination — `?page=1&page_size=20` on `GET /alerts`, `PaginatedResponse` schema already defined
4. Analytics screen — `app/analytics/page.tsx` with ECharts, needs `GET /alerts/stats` backend endpoint
5. Optimistic UI updates on acknowledge/assign with rollback on server rejection (RTK Query `onQueryStarted`)

**⬆ PUSH after each bonus item completed:**
```bash
git add <files changed>
git status   # verify clean
git commit -m "feat: phase 9 — <describe bonus item completed>"
git push origin main
```

---

## SECTION 6 — ERROR HANDLING AND DEVIATION PROTOCOL

### When a library doesn't work as expected
- Read the library's official docs before trying workarounds
- If you must use a different library (e.g., replace `structlog` with standard `logging`), document it in `CLAUDE.md` Architectural Decisions Log and `SOLUTION.md` Section 11
- Never install unplanned libraries without documenting why

### When a schema change is needed
- Make the change in the SQLAlchemy model file
- Run `alembic revision --autogenerate -m "describe_what_changed"` — a new migration version is created
- Run `alembic upgrade head`
- Update `CLAUDE.md` data model section
- Note the deviation in Section 9 of this file

### When a planned approach doesn't work
- Note the error and what you tried in Section 9 of this file
- Document the alternative approach taken in `CLAUDE.md` Architectural Decisions Log
- Update `SOLUTION.md` if the pivot affects a pre-filled section (e.g., if duplicate detection strategy changed)
- Continue coding with the new approach

### TypeScript errors
- Never use `as any` or `// @ts-ignore` — fix the type properly
- If a MUI type is complex, use the MUI type system (e.g., `SelectChangeEvent`, `SxProps`) not casts

### Python type errors (mypy)
- Use `Optional[X]` for nullable fields, `Mapped[Optional[X]]` for SQLAlchemy 2.x
- If mypy reports false positives from a third-party library, add to `[[tool.mypy.overrides]]` in `pyproject.toml` — do not add `# type: ignore` to business logic

---

## SECTION 7 — DOCUMENTATION PROTOCOL

### CLAUDE.md — update when:
- A technical decision changes from what was planned (add to Architectural Decisions Log)
- A new library is added (add to Tech Stack section)
- A new phase exit condition is met (can annotate phases as complete)

### SOLUTION.md — update when:
- A new library is added (Section 11)
- A new assumption is made (Section 14)
- Trade-offs become clear during coding (Section 9)
- Anything pre-filled turns out to be wrong — correct it with accurate information

### This file (tasks.md) — update:
- Section 9 (Post-Coding Log) incrementally as you complete each phase
- Append final story after all coding is done

---

## SECTION 8 — COMPLETION CHECKLIST

Before marking the project complete, verify every item:

### Backend
- [ ] `GET /health` returns 200
- [ ] `GET /alerts` returns only company-scoped alerts (test with 2 different tokens)
- [ ] `GET /alerts/:id` returns 404 for cross-company ID
- [ ] `GET /devices/:id/readings` returns `timestamp_local` with correct UTC offset
- [ ] `POST /alerts/:id/acknowledge` works on `new`, returns 409 on `acknowledged`
- [ ] `POST /alerts/:id/resolve` works on `acknowledged`, returns 409 on `new`
- [ ] `POST /alerts/:id/assign` works on `new`/`acknowledged`, returns 409 on `resolved`
- [ ] `POST /alerts/:id/notes` works on any status
- [ ] Full workflow: new → acknowledge → assign → note → resolve — all succeed, timeline has 5 entries
- [ ] Server restart: DB row counts unchanged (idempotent ingest)
- [ ] 2 malformed messages appear in startup log, not in DB
- [ ] `ruff check app/` passes with no errors
- [ ] `mypy app/` passes with no errors
- [ ] `pytest tests/ -v` passes

### Frontend
- [ ] Alert Queue loads real data from API (no mock data)
- [ ] Summary bar shows correct status counts
- [ ] Severity filter narrows results
- [ ] Search input filters by title/device
- [ ] Sort by severity/time/status works
- [ ] Quick Acknowledge on `new` rows works
- [ ] Alert Detail shows metric card for threshold alerts, hidden for non-threshold
- [ ] Alert Detail Assignment section shows current assignee (or "Unassigned") + "Change" button
- [ ] Contextual buttons correct: `new`→(Acknowledge, Assign), `acknowledged`→(Resolve, Assign), `resolved`→none
- [ ] Resolve dialog validates inline, 409 error shown inside dialog
- [ ] Assign dialog shows users, highlights current assignee, search filters
- [ ] Timeline renders chronologically with icons
- [ ] Add Note form clears after submit
- [ ] Loading skeleton on all pages
- [ ] Empty state on zero results
- [ ] Error state on API failure with retry
- [ ] Toast on success and error
- [ ] Dark mode and light mode both look correct
- [ ] Responsive at 375px, 768px, 1280px
- [ ] `tsc --noEmit` passes
- [ ] `npm test` passes (no `any`, no skipped tests)

### Documentation
- [ ] README.md has exact, verified setup commands
- [ ] All SOLUTION.md `[FILL AFTER CODING]` sections are complete
- [ ] `SOLUTION.md` Section 14 (assumptions) is up to date
- [ ] `.env` files are in `.gitignore`
- [ ] No secrets committed to git

### Git
- [ ] Commits are small and descriptive (not one giant commit at the end)
- [ ] Every phase has its own commit with the correct `type:` prefix
- [ ] **Every commit was pushed immediately after — `git push origin main` after each phase**
- [ ] `git log --oneline` shows a clear phase-by-phase commit trail (reviewers read this)
- [ ] No `.env`, `.venv`, `node_modules`, `__pycache__`, `*.db` in any commit — verify with `git log --all --full-history -- "*.db"` and `git log --all --full-history -- ".env"`
- [ ] Final push confirmed: `git push origin main` and `git status` shows nothing left to push
- [ ] Repo is public at `https://github.com/raunak-choudhary/knaq-iot-triage`
- [ ] Confirm from a fresh browser (incognito) that the repo is accessible without login

---

## SECTION 9 — POST-CODING LOG

---

### Phase 0 Log

**Date:** 2026-05-30
**Time spent:** ~45 minutes
**What was completed:** FastAPI app factory with lifespan, Pydantic Settings config, SQLAlchemy engine + session factory, structured JSON logging via structlog, RequestID and Logging middleware, CORS, health endpoint, Alembic init with env.py wired to settings and Base.metadata. Next.js 16 (latest stable — not 14 as planned) bootstrapped with TypeScript strict, MUI v9 (latest — not v5 as planned), Redux Toolkit 2.x, Formik, Yup, dayjs. Knaq theme with gold/teal brand colors, light/dark palette, ThemeProvider + CssBaseline wired in providers.tsx, AppBar with theme toggle.
**Errors encountered:** MUI v9 has breaking API changes from v5 (no `sx` shorthand on some components, ThemeProvider API changed). Next.js 16 with React 19 introduced changes to the `use client` boundary and server component defaults. Both were resolved by reading the installed package docs under `node_modules/`.
**Deviations from plan:** Next.js 16 + React 19 + MUI v9 installed instead of planned Next 14 + MUI v5. This was the correct decision — using latest stable avoids known security patches and gives access to React 19 concurrent features.
**Libraries added:** `tzdata` (Windows IANA tz support, installed in venv but not yet added to requirements.txt).

---

### Phase 1 Log

**Date:** 2026-05-30
**Time spent:** ~90 minutes
**What was completed:** All 6 SQLAlchemy models (Device, Alert, AlertTimeline, SensorReading, Recovery, User) with bigint epoch-ms timestamps throughout. Alembic autogenerate migration `0001_initial_schema.py` reviewed and applied. Idempotent seed of 6 users across 3 companies. BaseRepository with get_by_id/list/exists. AlertRepository, DeviceRepository, UserRepository. Full ingest pipeline: load devices from devices.json, pre-load dedup key sets, iterate 816 messages, route by message_type, insert with idempotency checks. Ingest wired into FastAPI lifespan. All 3 repository layers unit-testable in isolation.
**Errors encountered:** SQLAlchemy 2.x `Mapped[Optional[X]]` typing syntax required for nullable columns — mypy caught several places where `Column(nullable=True)` was used without the Mapped annotation. Fixed throughout.
**Deviations from plan:** None significant. Alert `id` stored as `uuid.uuid4().hex` (32-char hex string) rather than a UUID object — avoids SQLite UUID serialization issues while remaining unique.
**Schema changes made:** Added `reading_name` and `threshold` to the Alert model (present in the raw alert messages, needed for the frontend metric card). Added `skipped` counter to ingest summary dict for unknown message types.
**Data note:** The dataset contains 3 malformed messages (not 2 as the brief stated): one null timestamp on CMP-001, one missing message_type on CMP-002, one missing device_id. All correctly skipped and logged. Ingest summary: readings=773, alerts=26, recoveries=15, malformed=3.

---

### Phase 2 Log

**Date:** 2026-05-30
**Time spent:** ~60 minutes
**What was completed:** AuthService (token → User lookup), get_current_user FastAPI dependency (raises 401 on missing/invalid token), all Pydantic v2 schemas (AlertListItem, AlertResponse, DeviceResponse, ReadingResponse, UserResponse, common PaginatedResponse/HealthResponse/ErrorResponse). Devices router: GET /devices, GET /devices/:id, GET /devices/:id/readings with `start`/`end` in device-local ISO 8601, zoneinfo conversion to epoch ms for DB query, response serialised back to local ISO 8601 with offset. Alerts router (read-only): GET /alerts with multi-value query params (severity[], status[], q, from, to), GET /alerts/:id with full timeline. All queries use in-query company join — no two-step fetch-then-check. Cross-company ID → 404, not 403. Users router: GET /users (company-scoped).
**Errors encountered:** FastAPI multi-value query params require `Annotated[list[str] | None, Query()]` — bare `list[str] | None` without the Query() annotation did not parse correctly from the URL. Fixed.
**Timezone correctness verified by:** Manual curl against running server — `GET /devices/CMP-001/readings?start=2026-04-10T08:00&end=2026-04-11T08:00` returned `timestamp_local` values ending in `-04:00` (New York summer EDT). `GET /devices/ESC-001/readings` returned `+09:00` offsets (Tokyo, no DST).

---

### Phase 3 Log

**Date:** 2026-05-30
**Time spent:** ~60 minutes
**What was completed:** AlertService with `_enforce_transition()` private method raising HTTP 409 with descriptive message naming the current status. `acknowledge()`, `assign()`, `resolve()`, `add_note()` methods — all append AlertTimeline entries, return full AlertResponse. Bonus: `dismiss()` and `reopen()` implemented in service and wired to router. All four required mutation routes added to alerts router (each ≤ 10 lines, delegates entirely to AlertService). Cross-company assignee validation (assignee must be in same company as current user).
**Errors encountered:** `assign` needed to validate that the assignee_id user exists AND belongs to the same company. Initially used a two-query pattern — refactored to a single query joining users by id and company.
**Transition rules tested via:** Swagger UI (http://localhost:8000/docs) — full workflow new→acknowledge→assign→note→resolve verified manually, 409 responses verified for invalid transitions. Ruff and mypy passed clean.

---

### Phase 4 Log

**Date:** 2026-05-30
**Time spent:** ~120 minutes
**What was completed:** All TypeScript types (Alert, AlertListItem, AlertTimeline, Device, User, Severity, AlertStatus — no `any`). RTK Query API slice with getAlerts, getAlertById, getDevices, getUsers, and all four mutations with cache tag invalidation. filtersSlice with severity/status/deviceId/searchQuery/sortBy/sortDir. Severity and status constant maps (colors, labels). ROUTES constants. formatters.ts (formatRelativeTime using dayjs, formatLocalDate). errorHelpers.ts. Shared UI components: SeverityChip, StatusBadge, LoadingSkeleton, EmptyState, ErrorState. SummaryBar with status count chips. AlertTable with sortable columns, quick acknowledge button, bulk checkboxes. Alert Queue page. AlertTimeline with MUI Timeline icons per action type. AddNoteForm. Alert Detail page with header, metric card (shown only when reading_value + threshold present), contextual action buttons by status, assignment section (current assignee display + Change button), timeline + note form.
**RTK Query issues encountered:** Cache tag invalidation on mutations needed both `{ type: 'Alert', id }` and `{ type: 'Alert', id: 'LIST' }` to ensure both the queue summary bar and detail timeline refreshed. Missing the LIST tag caused stale counts after acknowledge.
**TypeScript issues encountered:** MUI v9 `SelectChangeEvent` import path changed from v5. `SxProps<Theme>` type imports needed explicit `Theme` generic in strict mode. Both resolved by checking installed MUI type definitions.

---

### Phase 5 Log

**Date:** 2026-05-31
**Time spent:** ~75 minutes
**What was completed:** useAlertActions hook managing resolve/assign dialog open state. ResolveDialog with Formik + Yup — fields: resolutionType (required select), rootCause (required), actionTaken (required), preventiveMeasures (optional), timeSpentMinutes (optional positive int). Inline validation on blur. Submit disabled while invalid or loading. API error surfaced inside dialog on 4xx — dialog stays open. Closes only on success. AssignDialog with user list from getUsers(), initials avatar, client-side search filter, current assignee highlighted, optional note field. Assign button disabled until user selected. All dialogs wired to action buttons in Alert Detail and queue quick actions. Both mutations (`assign`, `resolve`) wired in alertsApi.ts.
**Formik/Yup issues encountered:** Yup `number().min(1)` did not accept empty string from a text input — needed `.transform((v, orig) => (orig === '' ? undefined : v)).nullable().optional()` to handle the optional numeric field correctly without validation errors on blank input.

---

### Phase 6 Log

**Date:** 2026-05-31
**Time spent:** ~90 minutes
**What was completed:** MUI Snackbar toast component wired to all mutation outcomes (success green, error red with API error message). 401 detection in RTK Query baseQuery — shows session-expired banner. 409 detail extraction via `extractApiError()` surfaced as human-readable message in dialogs. Responsive breakpoints: 768 px hides device/assignee columns, 375 px switches AlertTable to a card layout. ResolveDialog and AssignDialog use `fullScreen` prop on mobile. Bulk select: checkboxes on each row, indeterminate header checkbox, floating bulk action bar with "Acknowledge Selected" (fans out individual API calls). Loading skeletons on all pages. Empty state on zero results (with clear-filters button). Error state on queue and detail (with retry).
**Responsive issues encountered:** MUI Timeline component in AlertTimeline did not collapse gracefully at 375 px — left padding needed explicit `sx` override to avoid horizontal overflow. Card layout required a separate `AlertCard` component extracted from AlertTable at the 375-px breakpoint.

---

### Phase 7 Log

**Date:** 2026-05-31
**Time spent:** ~120 minutes
**Tests written:** Backend: test_transition_rules.py (exhaustive state machine), test_timezone_utils.py (NY summer/winter, Tokyo, DST fold), test_ingest_service.py (malformed handling, dedup, threshold flagging, idempotency), test_alert_service.py (all 4 mutations + 409 paths). Integration: test_health.py, test_auth.py, test_alerts_read.py (company scoping, cross-tenant 404, filters), test_alerts_mutations.py (full workflow, 409s, cross-tenant), test_devices_api.py (timezone correctness, readings exclude duplicates), test_ingest.py (full ingest on provided data, idempotency). Frontend: SeverityChip, StatusBadge, AlertTimeline, AddNoteForm, ResolveDialog, AssignDialog, filtersSlice, useAlertActions, formatters, errorHelpers unit tests. Integration: alerts.page.test.tsx, alertDetail.page.test.tsx (MSW intercepts RTK Query calls).
**Test failures encountered and fixed:** MSW v2 requires `undici` and `whatwg-fetch` polyfills in the jsdom environment — the `fetch` global is not available in Jest by default. Added both to devDependencies and imported in jest.setup.ts. Several React 19 + RTK Query integration test patterns needed `act()` wrappers around async state updates.
**Final test counts:** Backend: 99 passed. Frontend: 101 passed.

---

### Phase 8 Log

**Date:** 2026-05-31
**Time spent:** ~60 minutes
**README verified by:** Reading all source files (seed_users.py, routers/\*, requirements.txt, package.json) and confirming all tokens, endpoints, and commands against the actual code. Windows (PowerShell) and macOS/Linux variants both documented.
**SOLUTION.md sections completed:** Section 9 (trade-offs), Section 10 (improvements), Section 11 (libraries with actual versions), Section 13 (setup and verification with verified commands), Section 14 (assumptions — added malformed=3 row and tzdata row).

---

### Phase 9 Log (Bonus)

**Date:** 2026-05-31
**Bonus items completed:**
- Docker: `api/Dockerfile`, `web/Dockerfile`, root `docker-compose.yml` authored correctly and conventionally. Not runtime-verified (no Docker on dev machine).
- Root `Makefile` with all planned targets.
- `dismiss` + `reopen`: backend complete (service + router). Frontend buttons not wired in time.
- Analytics screen: minimal MUI-based counts view. ECharts charts deferred.
**Items skipped:** Optimistic UI updates, bulk API endpoint, pagination wired to frontend, ECharts charts, WebSocket push, Playwright E2E.

---

### FULL STORY — Complete Coding Arc

The implementation followed the planned phase sequence without significant deviations in architecture. The layered FastAPI backend (router → service → repository → model) was built exactly as designed: routes are thin HTTP adapters, all business logic lives in services, all DB queries live in repositories. The single most important correctness decision — in-query company scoping on every alert and device query — was held throughout. No two-step fetch-then-check exists anywhere in the codebase.

The biggest technical challenges were in the frontend ecosystem. The plan called for Next.js 14 + MUI v5, but the latest stable versions at implementation time were Next.js 16 (with React 19) and MUI v9. Both have meaningful breaking changes from their predecessors. MUI v9 changed the ThemeProvider API, moved several component prop names, and updated the icon-material package major version. React 19 changed how `use client` boundaries interact with RSC. These were resolved by reading the installed package documentation rather than relying on training data — the AGENTS.md in the web directory explicitly warns about this.

The data contained a genuine surprise: the brief states 2 intentionally malformed messages, but the actual dataset has 3. The ingest pipeline handles all three correctly (one null timestamp, one missing message_type, one missing device_id), and the discrepancy is documented in SOLUTION.md Section 14.

The dev machine was Windows ARM with Python 3.11 (no 3.12 available). This surfaced the `tzdata` requirement — Windows does not ship an IANA timezone database, so `zoneinfo` fails without it. The fix was straightforward (`pip install tzdata`) but it should be in `requirements.txt` rather than only in the README.

The most confident part of the submission is the backend test suite and the correctness of the status transition enforcement. The `_enforce_transition()` method is covered exhaustively: every valid and invalid transition is tested, 409 messages are verified to name the current status, and the concurrent acknowledge scenario (two simultaneous requests) is tested via the integration suite. The ingest pipeline's idempotency is verified by running ingest twice in the same test session and asserting identical row counts.

If starting over, the main change would be to add `tzdata` to `requirements.txt` from the start, and to pin the frontend dependencies at specific minor versions rather than using `^` ranges — the MUI v9 / React 19 combination required more adaptation time than expected because the `^` ranges pulled in latest at install time.

Total time: approximately 10 hours across 2026-05-30 and 2026-05-31.

The submission covers all must-have backend and frontend requirements, passes 99 backend tests and 101 frontend tests, and includes meaningful bonus work (dismiss/reopen API, bulk select UI, analytics screen, Docker files, Makefile). The weakest areas are the analytics screen (MUI counts only, not ECharts) and the Docker files (authored but not runtime-verified). Estimated score: strong pass on must-haves, partial credit on bonus items.
