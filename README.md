# FOUNDR

**Build with evidence. Decide with confidence.**

AI-powered venture intelligence for founders — uniting multi-agent web research, deterministic citation verification, and mandatory human-in-the-loop governance.

Built for the **HETIC 2026 AI Agents for Founders Challenge**.

---

## Table of Contents

1. [Project Overview & Problem Statement](#1-project-overview--problem-statement)
2. [Why FOUNDR Is Needed](#2-why-foundr-is-needed)
3. [Core Features](#3-core-features)
4. [How the Four Research Agents Work](#4-how-the-four-research-agents-work)
5. [Human-in-the-Loop Approval Workflow](#5-human-in-the-loop-approval-workflow)
6. [Technology Stack](#6-technology-stack)
7. [System Architecture](#7-system-architecture)
8. [Repository Structure](#8-repository-structure)
9. [Prerequisites](#9-prerequisites)
10. [Local Installation Instructions](#10-local-installation-instructions)
11. [Environment Variable Configuration](#11-environment-variable-configuration)
12. [Supabase Database Setup & Schema Initialization](#12-supabase-database-setup--schema-initialization)
13. [Backend Startup Instructions](#13-backend-startup-instructions)
14. [Frontend Startup Instructions](#14-frontend-startup-instructions)
15. [API Endpoints & Purpose](#15-api-endpoints--purpose)
16. [Research Workflow Walkthrough](#16-research-workflow-walkthrough)
17. [Evidence Verification & Confidence Scoring](#17-evidence-verification--confidence-scoring)
18. [Report Generation & Export Functionality](#18-report-generation--export-functionality)
19. [Light Mode & Dark Mode](#19-light-mode--dark-mode)
20. [Security & Privacy Considerations](#20-security--privacy-considerations)
21. [Testing Instructions](#21-testing-instructions)
22. [Troubleshooting Common Issues](#22-troubleshooting-common-issues)
23. [Known Limitations & Future Improvements](#23-known-limitations--future-improvements)
24. [Screenshots](#24-screenshots)
25. [Contribution Guidelines](#25-contribution-guidelines)

---

## 1. Project Overview & Problem Statement

Early-stage founders spend dozens of hours manually assembling scattered market research, checking competitor pricing pages, identifying potential pilot customers, and screening investors before making high-stakes strategic decisions.

Generic AI chat tools speed up drafting, but they introduce severe reliability risks for startup strategy:
- **Hallucinated market numbers** (fabricated TAM/SAM/SOM estimates presented as fact)
- **Invented citations and non-existent URLs**
- **Assumed competitor pricing or unverified product claims**
- **Black-box advice with no human checkpoint before conclusions harden into action plans**

**FOUNDR** solves this by orchestrating four specialized web-research agents inside a persistent LangGraph state machine that strips unverified URLs deterministically, downgrades weak claims automatically, and **pauses execution at a mandatory human approval gate (`interrupt()`)** before synthesizing a strategic report.

---

## 2. Why FOUNDR Is Needed

| Traditional AI Research Assistants | FOUNDR Venture Intelligence |
| --- | --- |
| Generate smooth prose without verifying whether cited links were retrieved | Whitelists every URL against actual Tavily results from that run; strips invented citations |
| Present guesses and solid evidence with identical confidence | Assigns `verified`, `partially_verified`, or `unverified` badges and caps confidence scores |
| Synthesize end-to-end with zero intermediate founder control | Halts at a mandatory LangGraph `interrupt()` gate until the founder approves, edits, requests revisions, or rejects |
| Fabricate contact emails or send unsolicited outreach | Extracts publicly listed organizations only, scrubs emails/phones via regex, and saves human-editable drafts only |
| Silently fail over to paid API credits | Strictly uses configured free-tier or open-weight models and returns explicit `503` / `429` errors if unavailable |

---

## 3. Core Features

- **Workspace Navigation & Overview (`/dashboard`, `/ventures`, `/research`, `/reports`)**: Collapsible desktop sidebar, mobile navigation drawer, time-aware workspace overview highlighting pending approvals, active ventures, and ready strategy reports.
- **Guided 4-Step Venture Setup (`/new`)**: Plain-language wizard covering *Venture basics*, *Target market*, *Research preferences* (with collapsible lead scoring rules), and *Review & launch*, plus a clearly labeled static sample preview option.
- **Parallel Multi-Agent Execution (`/research/[id]`)**: Live polling progress across **Market Research**, **Competitor Research**, **Customer Discovery**, and **Investor Discovery**, with collapsible technical checkpoint metadata.
- **Interactive Founder Review Gate (`/research/[id]/review`)**: Tabbed evidence explorer featuring a competitor comparison matrix, per-finding `Approve` / `Edit` / `Reject` actions, editable outreach drafts, founder notes, targeted agent revisions, inline confirmations, and audit history.
- **Executive Strategy Reports (`/reports/[id]`)**: Clean eight-section reading layout with sticky section navigation, evidence charts, source attribution, risk severity badges, 30-day execution roadmap, and one-click Markdown and JSON exports.
- **AI Transparency & Settings (`/methodology`, `/settings`)**: Live integration readiness indicators (`/health`), light/dark theme controls, and methodology disclosures.

---

## 4. How the Four Research Agents Work

FOUNDR runs four research nodes concurrently from `validate_input` before converging at `collect_and_validate`:

1. **Market Research (`market_research` — Agent 1)**
   - Researches market drivers, industry trends, regulatory context, and documented customer pain points via Tavily.
   - Explicitly prohibited from inventing TAM/SAM/SOM metrics; surfaces unverified gaps under `unknowns`.
2. **Competitor Research (`competitor_research` — Agent 2)**
   - Identifies direct and adjacent market players from public web results.
   - Records publicly documented pricing and positioning without inventing unverified prices, populating a comparison table and differentiation angles.
3. **Customer Discovery (`lead_discovery` — Agent 3)**
   - Discovers publicly listed target organizations matching founder criteria.
   - Generates transparent qualification scores (`qualification_breakdown`) across up to 6 criteria (`0–25` per criterion), records public website links, scrubs any private email addresses or phone numbers, and creates human-only outreach drafts.
4. **Investor Discovery (`investor_intelligence` — Agent 4)**
   - Identifies publicly documented venture funds, angels, or accelerators aligned with sector, stage, and geography.
   - Separates verified thesis focus tags (`sector_focus`, `stage_focus`, `geography_focus`) from explicit `verification_gaps`.
5. **Strategy Synthesis (`strategy_synthesis` — Agent 5, Post-Approval Only)**
   - Unreachable until a founder decision (`approve` or `edit_and_approve`) resumes the graph.
   - Combines only approved and edited evidence into an executive summary, market/competitor syntheses, risk table, key assumptions, validation experiments, and a 30-day execution plan.

---

## 5. Human-in-the-Loop Approval Workflow

FOUNDR enforces human authority at the orchestration layer (`backend/app/workflow/graph.py`):

1. After all four research branches return into `collect_and_validate`, findings are validated with Pydantic v2 schemas and persisted to PostgreSQL (`agent_results`).
2. `human_approval_gate` invokes LangGraph `interrupt(...)`, checkpointing the full workflow state under `thread_id` (stored in Supabase PostgreSQL via `AsyncPostgresSaver`, or `MemorySaver` in in-memory local dev).
3. Execution stops completely — `strategy_synthesis` cannot execute without resuming through `POST /api/v1/research/{id}/review`.
4. The founder chooses one of four actions, submitted via `Command(resume=...)`:
   - **`approve`**: Marks non-rejected findings approved and runs `strategy_synthesis`.
   - **`edit_and_approve`**: Applies founder edits (title, summary, lead outreach drafts, per-item founder notes, rejected exclusions) before running `strategy_synthesis`.
   - **`request_revision`**: Records review feedback and routes back **only** to the targeted research branches selected by the founder, keeping untouched results intact.
   - **`reject`**: Marks the run `rejected`, records an audit entry in `human_reviews`, and terminates at `END` without generating a report.

---

## 6. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js `16.5.2` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS v4, shadcn/ui (`radix-ui`), `lucide-react`, Recharts `3.8`, `next-themes` |
| **Backend** | Python `3.11+`, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`, LangGraph, `httpx` |
| **AI & Web Search** | Google Gemini free tier via `google-genai` (`gemini-3.1-flash-lite` default, configurable via `GEMINI_MODEL`), Tavily free plan (`tavily-python`), optional `open_weight` adapter (e.g., Ollama / OpenAI-compatible endpoints) |
| **Persistence & Checkpointing** | Supabase PostgreSQL (`psycopg[binary,pool]` + `langgraph-checkpoint-postgres` `AsyncPostgresSaver`), automatic `InMemoryRepository` / `MemorySaver` fallback when `DATABASE_URL` is omitted in local dev |
| **Tooling & Testing** | `pytest`, `pytest-asyncio`, `ruff`, ESLint, `next build` |

---

## 7. System Architecture

```mermaid
flowchart TB
    Founder["Founder Browser<br/>(Next.js App Router · Light/Dark UI)"] -->|REST JSON over HTTP| API["FastAPI Backend<br/>(/api/v1 & CORS / Rate Limiter)"]
    API --> Repo["Repository Layer<br/>(PostgresRepository / InMemory)"]
    Repo --> Supa[(Supabase PostgreSQL<br/>5 App Tables + RLS)]
    API --> LG["LangGraph StateGraph"]
    LG --> CP["Checkpointer<br/>(AsyncPostgresSaver / MemorySaver)"]

    subgraph Parallel["Parallel Research Branches"]
        M["Market Research"]
        C["Competitor Research"]
        L["Lead Discovery"]
        I["Investor Intelligence"]
    end

    LG --> Val["validate_input"]
    Val --> Parallel
    M & C & L & I --> CV["collect_and_validate<br/>(URL Whitelist & Confidence Caps)"]
    M & C & L & I -.->|Tavily Free Plan| Tavily["Tavily Search API"]
    M & C & L & I -.->|Free-Tier / Open Weight| LLM["Gemini API / Open-Weight Adapter"]

    CV -->|Paused via interrupt| Gate["human_approval_gate"]
    Founder -->|"Command(resume=...) via /review"| Gate
    Gate -->|request_revision| Parallel
    Gate -->|reject| EndStop([END · No Report])
    Gate -->|"approve / edit_and_approve"| Synth["strategy_synthesis (Agent 5)"]
    Synth -.-> LLM
    Synth --> Supa
```

---

## 8. Repository Structure

```text
Foundr/
├── frontend/                        # Next.js 16 App Router workspace UI
│   ├── src/app/
│   │   ├── page.tsx                 # Public landing page
│   │   ├── dashboard/page.tsx       # Workspace overview (ventures, pending reviews, reports)
│   │   ├── ventures/page.tsx        # Venture projects directory with search
│   │   ├── research/page.tsx        # Research runs index with status filter
│   │   ├── new/page.tsx             # Guided 4-step venture setup wizard
│   │   ├── research/[id]/page.tsx   # Real-time agent progress workspace
│   │   ├── research/[id]/review/page.tsx # Human approval & editing gate
│   │   ├── reports/page.tsx         # Strategy reports directory
│   │   ├── reports/[id]/page.tsx    # 8-section executive report & exports
│   │   ├── settings/page.tsx        # Appearance toggle & live /health diagnostics
│   │   └── methodology/page.tsx     # AI disclosure & verification methodology
│   ├── src/components/              # AppShell, Navbar, ThemeProvider, ThemeToggle, EvidenceCard, Charts, ui/*
│   └── src/lib/                     # Typed REST client (api.ts) and TypeScript schemas (types.ts)
├── backend/                         # FastAPI + LangGraph service
│   ├── app/
│   │   ├── __main__.py              # Windows SelectorEventLoop entrypoint (python -m app)
│   │   ├── main.py                  # App factory, CORS, request ID middleware, lifespan
│   │   ├── api/                     # health.py & v1/{projects,research,reports}.py
│   │   ├── core/                    # config.py, errors.py, logging.py (secret redaction), security.py
│   │   ├── db/                      # schema.sql, repository.py, checkpointer.py
│   │   ├── providers/               # Gemini, Open-Weight, and Tavily adapters
│   │   ├── schemas/                 # Pydantic v2 models (Venture, Research, Review, Report)
│   │   ├── agents/                  # base.py (URL verification), market, competitor, leads, investors, synthesis
│   │   └── workflow/                # state.py, graph.py, runner.py, demo_fixture.py
│   ├── tests/                       # Unit, workflow, security, and live DB persistence tests
│   └── pyproject.toml               # Python dependencies, pytest, and ruff configuration
├── docs/                            # Hackathon architecture, AI disclosure, benchmarks & responsible AI docs
├── render.yaml                      # Deployment manifest template for Render (optional; not auto-deployed)
├── .env.example                     # Safe environment variable template (placeholders only)
├── .gitignore                       # Excludes .env*, .venv/, node_modules/, .next/, caches
└── README.md
```

---

## 9. Prerequisites

- **Python**: `3.11` or newer
- **Node.js**: `20+` LTS and `npm`
- **Google Gemini API Key** (Free Tier via Google AI Studio — no billing required) *or* a local Open-Weight server such as Ollama
- **Tavily API Key** (Eligible Free Plan) for live web search
- **Supabase PostgreSQL Project** *(optional in local development; required for persistent database & LangGraph checkpoint survival across restarts)*

> **Note:** Availability of live research depends on valid Gemini (or open-weight) and Tavily API credentials and their respective provider rate/quota limits. Without keys configured, you can still inspect the full workflow locally using the labeled **Preview with Static Sample** option.

---

## 10. Local Installation Instructions

### Clone the Repository

```bash
git clone https://github.com/AmArChOuBeYu2/Foundr.git
cd Foundr
```

### Install Backend Dependencies

**Windows (PowerShell):**

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
cd ..
```

**macOS / Linux:**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cd ..
```

### Install Frontend Dependencies

```bash
cd frontend
npm install
cd ..
```

---

## 11. Environment Variable Configuration

Create two local environment files — **`backend/.env`** and **`frontend/.env.local`** — using `.env.example` as a reference. **Never commit `.env`, `.env.local`, API keys, service-role keys, or database passwords to Git.**

### `backend/.env` (Placeholder Template)

```env
# LLM Provider: "gemini" (free tier) or "open_weight" (e.g., local Ollama)
LLM_PROVIDER=gemini

# Google Gemini Free Tier (https://aistudio.google.com/)
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.1-flash-lite

# Optional Open-Weight Provider (used when LLM_PROVIDER=open_weight)
OPEN_WEIGHT_BASE_URL=http://localhost:11434/v1
OPEN_WEIGHT_MODEL=llama3.1:8b
OPEN_WEIGHT_API_KEY=ollama

# Tavily Free Plan Search (https://tavily.com/)
TAVILY_API_KEY=your-tavily-api-key

# Supabase PostgreSQL (leave empty or placeholder in local dev to use InMemory storage)
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
DATABASE_URL=postgresql://postgres:your-db-password@db.your-project-ref.supabase.co:5432/postgres

# Security & CORS
FRONTEND_ORIGIN=http://localhost:3000
ENVIRONMENT=development
RATE_LIMIT_RESEARCH_PER_MINUTE=10
```

### `frontend/.env.local` (Placeholder Template)

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

> **Placeholder Safety:** Backend settings explicitly treat placeholder strings (e.g., `your-gemini-api-key`, `your-db-password`, `your-project-ref`) as unset so accidental template values fall back safely instead of triggering malformed network connections.

---

## 12. Supabase Database Setup & Schema Initialization

FOUNDR uses five PostgreSQL tables defined in `backend/app/db/schema.sql`, plus LangGraph checkpoint tables managed by `AsyncPostgresSaver.setup()`:

| Table | Purpose |
| --- | --- |
| `projects` | Stores venture input briefs (`name`, `idea`, `industry`, `geography`, `target_customers`, `business_stage`, `budget`, `qualification_criteria`). |
| `research_runs` | Tracks run lifecycle (`pending`, `running`, `awaiting_human_review`, `synthesizing`, `completed`, `rejected`, `failed`), unique `thread_id`, and live `agent_states`. |
| `agent_results` | Persists validated findings, leads, investors, unknowns, token estimates, and durations per `(research_run_id, agent_type)`. |
| `human_reviews` | Immutable audit log of founder decisions (`approve`, `edit_and_approve`, `request_revision`, `reject`), founder notes, and targeted revision history. |
| `reports` | Stores finalized, human-approved `VentureReport` JSON payloads linked 1:1 to `research_runs`. |

### Initialization Steps

1. In your Supabase Dashboard (**Project Settings → Database**), copy the **Session Pooler** URI (`port 5432`) if your network uses IPv4 (recommended for Windows and cloud containers), and place it in `backend/.env` as `DATABASE_URL` (URL-encoding any special characters in the password).
2. Either paste `backend/app/db/schema.sql` into the **Supabase SQL Editor** or simply start the backend: `PostgresRepository.open()` and `AsyncPostgresSaver.setup()` safely apply `CREATE TABLE IF NOT EXISTS` and checkpoint setup automatically on startup.
3. No API keys or third-party credentials are ever stored inside PostgreSQL.

---

## 13. Backend Startup Instructions

**Windows (PowerShell — recommended command):**

```powershell
cd backend
.venv\Scripts\python.exe -m app
```

*(Running `python -m app` executes `backend/app/__main__.py`, which applies `WindowsSelectorEventLoopPolicy` prior to starting Uvicorn so `psycopg` async connection pools work reliably with PostgreSQL on Windows.)*

**macOS / Linux:**

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

Verify readiness at [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health). Health responses expose non-secret boolean flags (`gemini_configured`, `tavily_configured`, `postgres_configured`) and active provider/model identifiers.

---

## 14. Frontend Startup Instructions

Open a second terminal:

```bash
cd frontend
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 15. API Endpoints & Purpose

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Non-secret service status, provider/model selection, and DB/API readiness flags. |
| `POST` | `/api/v1/projects` | Create and validate a venture project (`201`). |
| `GET` | `/api/v1/projects` | List venture projects ordered by creation time. |
| `GET` | `/api/v1/projects/{project_id}` | Fetch details for a specific venture project. |
| `POST` | `/api/v1/research/start` | Validate venture input or reference `project_id`, allocate a LangGraph `thread_id`, and start research (`202`, rate-limited). |
| `GET` | `/api/v1/research` | List recent research runs (`limit` `1–100`) with current agent progress. |
| `GET` | `/api/v1/research/{research_id}` | Poll live execution status for all four research activities. |
| `GET` | `/api/v1/research/{research_id}/review` | Load aggregated findings, leads, investors, source links, uncertainty counts, and review history. |
| `POST` | `/api/v1/research/{research_id}/review` | Submit founder decision (`approve`, `edit_and_approve`, `request_revision`, `reject`) to resume the interrupted LangGraph thread. |
| `GET` | `/api/v1/reports/{report_id}` | Retrieve an approved strategic report. |
| `GET` | `/api/v1/reports/{report_id}/export` | Export an approved report (`?format=markdown` or `?format=json`). |

---

## 16. Research Workflow Walkthrough

1. **Navigate to `/new` (`Start New Research`)**: Enter your venture name, industry, business idea (Step 1), target geography, stage, and customer profile (Step 2), validation budget and optional customer qualification criteria under *Advanced settings* (Step 3), and inspect the summary on Step 4.
2. **Launch Live Research or Preview Static Sample**: Click **Start Live Research** (requires `GEMINI_API_KEY` or open-weight model + `TAVILY_API_KEY`) or **Preview with Static Sample**.
3. **Monitor Progress (`/research/[id]`)**: Observe status indicators (`Waiting`, `In progress`, `Completed`, `Needs attention`) for *Market Research*, *Competitor Research*, *Customer Discovery*, and *Investor Discovery*. When all finish, click **Review Findings & Decide**.
4. **Human Approval Gate (`/research/[id]/review`)**: Inspect verified vs. unverified counts, inspect source URLs, edit finding titles/summaries/outreach drafts, reject weak claims, attach notes, optionally select areas for **Request Revision**, or confirm **Reject Research** / **Approve & Generate Report**.
5. **Explore & Export Report (`/reports/[id]`)**: Read the eight-section strategy briefing, copy draft outreach emails manually, and download Markdown or JSON exports.

---

## 17. Evidence Verification & Confidence Scoring

Every research item returned by an LLM goes through `verify_sources_and_confidence` in `backend/app/agents/base.py`:

- **URL Whitelisting**: Cited URLs are normalized and checked against the exact URLs returned by Tavily in that execution. Any non-retrieved URL is stripped automatically.
- **Deterministic Evidence Classification & Caps**:
  - **0 verified sources (`unverified`)**: Confidence is capped at **`<= 0.35`**, and an explicit warning caveat is appended to `assumptions`.
  - **1 verified source (`partially_verified` or `unverified`)**: Confidence is capped at **`<= 0.72`**, noting that a second independent primary source should be checked.
  - **2+ verified sources**: Marked **`verified`** (`0.65–0.95`) unless text contains uncertainty cues or the model flagged `partially_verified` (`<= 0.78`) / `unverified` (`<= 0.45`).
- **Lead Contact Scrubbing**: `strip_private_contacts` in `backend/app/agents/leads.py` removes email addresses and phone patterns from outreach drafts so private contact details are never invented or stored.

---

## 18. Report Generation & Export Functionality

Strategy reports become available exclusively at `/reports/{id}` after an `approve` or `edit_and_approve` resume action:
- **Eight Structured Sections**: *Executive Summary*, *Market Opportunity*, *Competitors* (comparison table + evidence cards), *Potential Customers* (qualification chart, rubric breakdown, copyable drafts), *Investors*, *Risks & Key Assumptions*, *Validation Experiments*, and *Execution Roadmap (30 Days)*.
- **Markdown Export**: `GET /api/v1/reports/{id}/export?format=markdown` returns structured Markdown rendered via `render_report_markdown`, downloaded directly as `foundr-<venture>-report.md`.
- **JSON Export**: `GET /api/v1/reports/{id}/export?format=json` returns the validated `VentureReport` JSON attachment.

---

## 19. Light Mode & Dark Mode

FOUNDR includes full system-aware **Light** and **Dark** theme support powered by `next-themes` (`attribute="class"`, `defaultTheme="system"`, `enableSystem`) and CSS design tokens defined in `frontend/src/app/globals.css`:
- Light theme pairs warm off-white surfaces (`#f8f7f4`) and white cards with deep slate typography and restrained indigo accents.
- Dark theme pairs deep slate foundations (`#0d1321` / `#151e30`) with crisp readable text and calibrated chart/border contrast.
- Accessible from the workspace sidebar, mobile header, landing navbar, and `/settings`, persisting reliably across page refreshes in `localStorage`.

---

## 20. Security & Privacy Considerations

- **Secret Hygiene**: API keys, database URLs, and service-role keys stay strictly server-side in `backend/.env` and are scrubbed from structured logs and error responses by `redact_secrets` (`backend/app/core/logging.py`). Nothing secret is placed in PostgreSQL or `NEXT_PUBLIC_*` bundles.
- **Input Validation & Safety**: Strict Pydantic v2 field validation, length bounds, HTML/control-character sanitization, strict CORS origins (`FRONTEND_ORIGIN`), security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`), and a sliding-window rate limiter on `/api/v1/research/start`.
- **No Unattended Actions**: FOUNDR never sends emails, submits forms, processes payments, or executes model-generated code.
- **Supabase Row Level Security**: `backend/app/db/schema.sql` enables `ROW LEVEL SECURITY` policies scoped to `auth.uid() = owner_id` across all five application tables when Supabase `auth` is present.
- **Free-Tier Data Handling**: Public Google AI Studio free-tier usage may be subject to provider review under Google's terms; avoid pasting regulated PII or confidential trade secrets unless running a local open-weight model (`LLM_PROVIDER=open_weight`).

---

## 21. Testing Instructions

### Backend Lint & Automated Tests

**Windows:**

```powershell
backend\.venv\Scripts\python.exe -m ruff check backend
backend\.venv\Scripts\python.exe -m pytest backend/tests -v
```

**macOS / Linux:**

```bash
backend/.venv/bin/python -m ruff check backend
backend/.venv/bin/python -m pytest backend/tests -v
```

- Standard unit and workflow tests run deterministically with in-memory repositories/checkpointers and mocked/fixture providers without spending Gemini or Tavily credits.
- Optional PostgreSQL persistence tests execute automatically when a live `DATABASE_URL` is configured in `backend/.env` (or skipped cleanly otherwise).

### Frontend Lint & Production Build

```bash
cd frontend
npm run lint
npm run build
```

---

## 22. Troubleshooting Common Issues

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| `psycopg` async pool error on Windows (`ProactorEventLoop`) | Starting Uvicorn directly on Windows bypasses selector event loop | Run `.venv\Scripts\python.exe -m app` from `backend/` instead of invoking `uvicorn` standalone. |
| `503 MISSING_API_KEY` on live run | `GEMINI_API_KEY` or `TAVILY_API_KEY` missing or still a placeholder | Add real free-tier keys in `backend/.env`, restart backend, or use **Preview with Static Sample**. |
| `429 QUOTA_EXCEEDED` during live run | Gemini free-tier RPM/daily quota or Tavily monthly credits reached | Wait for rate-limit window reset or switch to `LLM_PROVIDER=open_weight` with local Ollama. |
| IPv6 / timeout error connecting to Supabase PostgreSQL | Direct `db.*.supabase.co:5432` resolves to IPv6 on an IPv4-only network | Use the **Session Pooler** URI (`aws-0-...pooler.supabase.com:5432`) from Supabase Dashboard. |
| Port `3000` or `8000` already in use (`Errno 10048`) | Stale background dev server still bound | Stop old Node/Python processes bound to `3000` / `8000` and relaunch. |
| Frontend cannot reach backend (`NetworkError` / CORS) | `NEXT_PUBLIC_API_URL` or `FRONTEND_ORIGIN` mismatch | Ensure `frontend/.env.local` has `NEXT_PUBLIC_API_URL=http://localhost:8000` and `backend/.env` includes `http://localhost:3000`. |

---

## 23. Known Limitations & Future Improvements

- **Not Yet Deployed to Production**: This repository is configured and verified locally (`http://localhost:3000` and `http://127.0.0.1:8000`). Cloud deployment (Vercel / Render) is documented via `render.yaml` but has not been executed in this workspace.
- **Single-Workspace Access Model**: Supabase RLS policies (`owner_id`) are prepared in SQL, while interactive Supabase Auth sign-in/multi-tenant workspace switching is left for post-MVP iteration.
- **Public Web Coverage Bias**: Tavily search naturally emphasizes SEO-indexed English web sources; niche regional players, stealth startups, and private B2B pricing may be absent and appear as `unknowns`.
- **Single Primary Export Formats**: Markdown and JSON exports are supported today; direct PDF / slide-deck generation is planned for future releases.

---

## 24. Screenshots

Screenshots have not yet been captured in this repository. Recommended views to capture once launched locally:
1. **Workspace Overview (`/dashboard`)** — Light & Dark Mode *(Placeholder: add `docs/assets/dashboard.png`)*
2. **4-Step Research Wizard (`/new`)** *(Placeholder: add `docs/assets/wizard.png`)*
3. **Human Approval Gate (`/research/[id]/review`)** *(Placeholder: add `docs/assets/review-gate.png`)*
4. **Final Strategy Report (`/reports/[id]`)** *(Placeholder: add `docs/assets/strategy-report.png`)*

---

## 25. Contribution Guidelines

1. Fork or branch from `main` without committing `.env`, `.env.local`, `node_modules/`, `.venv/`, or generated caches.
2. Keep frontend styling aligned with CSS design tokens in `frontend/src/app/globals.css` (supporting both Light and Dark themes) and preserve TypeScript strictness (`npm run lint && npm run build`).
3. Keep backend changes covered by Pydantic schemas and tests (`ruff check backend && pytest backend/tests -v`), and never add paid AI fallbacks or bypass URL verification rules.
4. Open a concise pull request describing the change, affected routes/modules, and tests run.

---

## Supporting Documentation

- [Architecture Overview](docs/architecture.md)
- [AI Disclosure & Model Inventory](docs/ai-disclosure.md)
- [Human Judgment & Approval Design](docs/human-judgment.md)
- [Responsible AI & Limitations](docs/responsible-ai.md)
- [Time-Saved Benchmark Report](docs/time-saved-report.md)
