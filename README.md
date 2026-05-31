# Knaq — IoT Alert Triage & Resolution System

A production-grade, full-stack IoT alert triage application built for a multi-tenant facility management company. The system ingests raw device messages from 10 IoT sensors across three companies (Brookfield Properties, Hines, Mitsui Fudosan), validates and deduplicates them, and exposes a REST API with company-scoped bearer-token auth, timezone-aware readings, and server-enforced status transitions with full audit timelines. The frontend is a Next.js App Router application with MUI v9 and RTK Query that presents a real-time alert queue, per-alert detail view with triage actions, and a full resolution workflow.

---

## Prerequisites

- **Python 3.11+** (3.12 also works; dev machine used 3.11)
- **Node 18+** (tested on 22)
- **git**
- **Windows only:** `tzdata` Python package is included in the setup steps below — Windows does not ship with an IANA timezone database, so it must be installed explicitly.

---

## Repository Structure

```
knaq-iot-triage/
  api/               # FastAPI backend (Python + SQLAlchemy + SQLite)
  web/               # Next.js frontend (TypeScript + MUI v9 + RTK Query)
  data/
    devices.json           # 10 IoT devices across 3 companies
    sensor_messages.json   # 816 raw sensor messages
  docs/plans/        # Detailed implementation plan
  CLAUDE.md          # Architecture, tech stack, phases
  SOLUTION.md        # Design decisions and trade-offs
  tasks.md           # Agent coding instructions and phase log
  Makefile           # Dev convenience targets
  docker-compose.yml # Bonus: one-command bring-up
```

---

## Backend Setup

The app auto-runs Alembic migrations, seeds users, and ingests all device data on startup. No separate migration or seed step is required.

### Windows (PowerShell)

```powershell
cd api
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt -r requirements-dev.txt
pip install tzdata            # required on Windows for IANA timezone support
copy .env.example .env
uvicorn app.main:app --port 8000
```

### macOS / Linux

```bash
cd api
python3.11 -m venv .venv      # or python3.12
source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --port 8000
```

On startup you will see log lines for `migrations_complete`, `seed_users_complete`, and `ingest_summary` (reports readings / alerts / recoveries / malformed counts). The process is **idempotent** — restarting the server never creates duplicate records.

- **Swagger UI:** http://localhost:8000/docs
- **Health check:** http://localhost:8000/health

---

## Frontend Setup

```bash
cd web
npm install
```

**Windows:**
```powershell
copy .env.example .env.local
```

**macOS / Linux:**
```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Open http://localhost:3000. The default token (`token-alice-brookfield`) scopes the view to Brookfield Properties devices: ELV-001, ELV-002, ESC-002, CMP-001. Change `NEXT_PUBLIC_AUTH_TOKEN` in `web/.env.local` to switch company scope.

---

## Seeded User Tokens

Six users are seeded across three companies on first startup. Use any token as the `Authorization: Bearer <token>` header (or set it in `web/.env.local` as `NEXT_PUBLIC_AUTH_TOKEN`).

| Token | Name | Role | Company |
|---|---|---|---|
| `token-alice-brookfield` | Alice Chen | Building Manager | Brookfield Properties |
| `token-bob-brookfield` | Bob Martinez | Technician | Brookfield Properties |
| `token-carol-hines` | Carol Kim | Building Manager | Hines |
| `token-dave-hines` | Dave Okafor | Technician | Hines |
| `token-eve-mitsui` | Eve Tanaka | Building Manager | Mitsui Fudosan |
| `token-frank-mitsui` | Frank Sato | Technician | Mitsui Fudosan |

Each token grants access only to alerts and devices belonging to that user's company. Cross-company alert lookups return `404` — not `403` — to avoid confirming the existence of IDs to cross-tenant callers.

---

## API Endpoints

All endpoints require `Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Health check (no auth required) |
| `GET` | `/alerts` | List alerts (company-scoped). Filters: `severity`, `status`, `device_id`, `q`, `from`, `to`. |
| `GET` | `/alerts/:id` | Single alert with full timeline |
| `POST` | `/alerts/:id/acknowledge` | Transition `new → acknowledged` |
| `POST` | `/alerts/:id/assign` | Assign to a user (body: `assignee_id`, optional `note`) |
| `POST` | `/alerts/:id/resolve` | Transition `acknowledged → resolved` (body: resolution fields) |
| `POST` | `/alerts/:id/notes` | Add a note (no status change) |
| `POST` | `/alerts/:id/dismiss` | Transition `new\|acknowledged → dismissed` (bonus) |
| `POST` | `/alerts/:id/reopen` | Transition `resolved\|dismissed → acknowledged` (bonus) |
| `GET` | `/devices` | List devices (company-scoped) |
| `GET` | `/devices/:id` | Single device |
| `GET` | `/devices/:id/readings` | Readings in time range. Params: `start`, `end` (local ISO 8601 in device timezone). |
| `GET` | `/users` | List users in the requester's company |

Invalid status transitions return `409 Conflict` with a descriptive message naming the current status.

---

## Running Tests

### Backend

**Windows (PowerShell, with venv active):**
```powershell
cd api
.venv\Scripts\python.exe -m pytest -q
```

**macOS / Linux (with venv active):**
```bash
cd api
pytest -q
```

Expected: **99 tests pass**.

### Frontend

```bash
cd web
npm test -- --watchAll=false
```

Expected: **101 tests pass**.

---

## Docker (Bonus)

A `docker-compose.yml` is provided at the project root. This was authored correctly and conventionally but was not runtime-verified on the development machine (Windows ARM with no Docker Desktop). Reviewers with Docker installed can use:

```bash
docker compose up --build
```

This brings up:
- `api` on port 8000 (auto-migrates, seeds, and ingests on container start)
- `web` on port 3000

---

## Design Rationale

See [SOLUTION.md](SOLUTION.md) for full design rationale covering schema decisions, duplicate detection, status-transition enforcement, RTK Query cache strategy, timezone handling, trade-offs made, and assumptions.
