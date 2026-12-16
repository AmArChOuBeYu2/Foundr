# FOUNDR AI Disclosure & Model Inventory

This document discloses all runtime AI models, search tools, providers, free-tier plans, estimated usage per run, and AI coding assistants used during development.

---

## 1. Runtime Models, Providers & Tools

| Component | Exact Identifier | Provider / Plan | Role in FOUNDR |
| --- | --- | --- | --- |
| Primary Reasoning & Extraction LLM | `gemini-3.1-flash-lite` (configurable via `GEMINI_MODEL`) via `google-genai` SDK | Google AI Studio **Free Tier** (no billing account attached) | Structured JSON synthesis of retrieved search snippets for Agents 1–4 and post-approval Strategy Synthesis (Agent 5). |
| Open-Weight Model Adapter (Alternative) | Configurable via `LLM_PROVIDER=open_weight` (`OPEN_WEIGHT_MODEL`, default `llama3.1:8b`) | Local Ollama / self-hosted OpenAI-compatible open-weight server | Drop-in open-weight runtime replacement without modifying any agent logic. |
| Web Research Engine | `tavily-python` (`AsyncTavilyClient`, `search_depth="basic"`) | Tavily **Free Plan** | Live public web discovery returning URLs, titles, snippets, and publication dates. |
| Orchestration & Checkpointing | `langgraph` + `MemorySaver` / `AsyncPostgresSaver` | Open Source (MIT) | Parallel branch coordination, deterministic `interrupt()` pause, and `Command(resume=...)` durability. |

**No Paid Fallback Policy:** FOUNDR never configures or invokes any paid LLM API as an automatic fallback. Missing keys raise `503 MISSING_API_KEY` (`MissingAPIKeyError`) and rate/quota errors raise `429 QUOTA_EXCEEDED` (`QuotaExceededError`).

---

## 2. Estimated API Calls & Token Budget Per Research Run

| Stage | Tavily Calls (`search_depth="basic"`) | LLM Calls (`gemini-3.1-flash-lite`) | Estimated Total Tokens (Input + Output) |
| --- | --- | --- | --- |
| Agent 1: Market Intelligence | 3 queries (`max_results=4`) | 1 structured JSON call | ~2,500 – 4,500 tokens |
| Agent 2: Competitor Intelligence | 3 queries (`max_results=4`) | 1 structured JSON call | ~2,500 – 4,500 tokens |
| Agent 3: Lead Discovery | 2 queries (`max_results=5`) | 1 structured JSON call | ~2,200 – 4,000 tokens |
| Agent 4: Investor Intelligence | 2 queries (`max_results=5`) | 1 structured JSON call | ~2,200 – 4,000 tokens |
| Agent 5: Strategy Synthesis (Post-Approval) | 0 queries | 1 structured JSON call | ~3,000 – 5,500 tokens |
| **Total Per Full Approved Run** | **10 Tavily credits** | **5 LLM calls** | **~12,400 – 22,500 tokens (estimated)** |

*Notes:*
- Exact token counts vary with snippet length and venture complexity and are logged per `AgentResult.token_estimate` from `response.usage_metadata`.
- Keeping a complete run to **5 Gemini requests** stays well inside typical Google AI Studio free-tier per-minute and daily caps while using ~10 credits out of Tavily's monthly free quota.
- If a founder selects `request_revision` for a single agent, only that agent's 2–3 Tavily queries and 1 LLM call execute.

---

## 3. Development AI Coding Assistants Disclosure

- **Antigravity (Google DeepMind Agentic Coding Assistant):** Used during development by the primary developer to scaffold the monorepo, implement FastAPI/LangGraph modules, author shadcn/ui frontend pages, generate unit/integration tests, and draft documentation. All generated code, security rules, and tests were inspected, executed, and verified locally.
