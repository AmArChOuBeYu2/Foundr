# FOUNDR System Architecture

## 1. High-Level Overview

FOUNDR is a decoupled monorepo combining a **Next.js App Router** frontend (`frontend/`), a **FastAPI + LangGraph** orchestration backend (`backend/`), and **Supabase PostgreSQL** persistence (`backend/app/db/schema.sql`).

```text
+-------------------------------------------------------------------+
|                     Next.js App Router (Vercel)                   |
|  Landing | Dashboard | New Brief | Workspace | Review Gate | Report |
+----------------------------------+--------------------------------+
                                   | HTTPS REST (JSON + X-Request-ID)
                                   v
+-------------------------------------------------------------------+
|                    FastAPI API Layer (Render)                     |
|  CORS Guard · Rate Limiter · Pydantic v2 Validation · Error Handler|
+----------------------------------+--------------------------------+
                                   |
                                   v
+-------------------------------------------------------------------+
|               LangGraph StateGraph (thread_id scoped)             |
|                                                                   |
|  [validate_input]                                                 |
|         | (concurrent superstep fan-out)                          |
|         +---> [market_research] --------+                         |
|         +---> [competitor_research] ----+                         |
|         +---> [lead_discovery] ---------+--> [collect_and_validate]|
|         +---> [investor_intelligence] --+           |             |
|                                                     v             |
|                                        [human_approval_gate]      |
|                                            (interrupt())          |
|                                                     |             |
|                         Command(resume=...)         |             |
|            +-----------------+----------------------+             |
|            |                 |                      |             |
|         reject       request_revision      approve / edit_approve |
|            |                 |                      |             |
|           END      (targeted agent re-run)          v             |
|                                            [strategy_synthesis]   |
|                                                     |             |
|                                                    END            |
+-------------------------------------------------------------------+
         |                                  |
         v                                  v
+--------------------+             +--------------------------------+
| External Free-Tier |             | Supabase PostgreSQL / Local Dev|
| - Gemini API       |             | - projects, research_runs      |
| - Tavily Search    |             | - agent_results, human_reviews |
| - Open-Weight Alt. |             | - reports, AsyncPostgresSaver  |
+--------------------+             +--------------------------------+
```

---

## 2. Backend Module Layout

- `backend/app/main.py`: FastAPI factory, CORS origin enforcement, `X-Request-ID` correlation middleware, secret-redacting error handlers, and lifespan management.
- `backend/app/core/`:
  - `config.py`: `pydantic-settings` environment loader with placeholder rejection.
  - `security.py`: Input sanitization (HTML/control-char stripping), safe HTTP URL checks, private contact regex redaction, and IP sliding-window rate limiter.
  - `logging.py`: Log scrubbing filter preventing secret leakage.
  - `errors.py`: Typed exceptions (`MissingAPIKeyError`, `QuotaExceededError`, `ProviderUnavailableError`, `WorkflowConflictError`, `ResourceNotFoundError`).
- `backend/app/schemas/`: Pydantic v2 contracts (`VentureInput`, `SourceReference`, `ResearchFinding`, `LeadRecord`, `InvestorRecord`, `AgentResult`, `HumanReview`, `VentureReport`, `ResearchRunStatus`).
- `backend/app/providers/`:
  - `llm.py`: `LLMProvider` abstraction with `GeminiProvider` (`google-genai`) and `OpenWeightProvider` (OpenAI-compatible Ollama/vLLM endpoint).
  - `search.py`: `WebSearchProvider` abstraction with `TavilySearchProvider` (`tavily-python`).
- `backend/app/agents/`: Specialized modules (`market.py`, `competitor.py`, `leads.py`, `investors.py`, `synthesis.py`) plus deterministic URL verification (`base.py`).
- `backend/app/workflow/`: `state.py` reducers, `graph.py` LangGraph topology, `runner.py` background execution & idempotent resume locks, and `demo_fixture.py` explicitly labeled static sample fixture.
- `backend/app/db/`: `schema.sql`, `repository.py` (`InMemoryRepository` + `PostgresRepository`), and `checkpointer.py` (`MemorySaver` in local dev, `AsyncPostgresSaver` when `DATABASE_URL` is configured).

---

## 3. Idempotent Interrupt & Checkpointing Design

1. When `POST /api/v1/research/start` is called, a UUID `research_id` and deterministic `thread_id` (`foundr-<uuid>`) are created.
2. Four research nodes execute concurrently, each persisting `AgentRunState` updates and `AgentResult` records.
3. `collect_and_validate` validates every output through Pydantic and transitions the run to `awaiting_human_review`.
4. `human_approval_gate` executes **zero external API calls** and calls LangGraph `interrupt(...)`. State is serialized cleanly to `AsyncPostgresSaver` (prod) or `MemorySaver` (dev).
5. `POST /api/v1/research/{id}/review` acquires a per-run async lock, checks that `status == "awaiting_human_review"` (returning `409 Conflict` on duplicate submissions), and invokes `graph.ainvoke(Command(resume=...), config={"configurable": {"thread_id": run.thread_id}})`.
6. Only `approve` or `edit_and_approve` routes to `strategy_synthesis`; `reject` terminates at `END` with no report created; `request_revision` re-runs only the selected agent(s) and pauses at `interrupt()` again.
