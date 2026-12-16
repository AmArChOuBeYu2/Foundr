# Responsible AI, Limitations, Privacy & Failure Modes

## 1. Privacy & Data Protection
- **No Secret Storage in DB:** API keys (`GEMINI_API_KEY`, `TAVILY_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are read strictly from environment variables and scrubbed from logs and HTTP error responses (`app/core/logging.py`).
- **No Private Personal Data Collection:** Agent 3 (Lead Discovery) targets publicly listed organizations only. Regex sanitization (`strip_private_contacts`) strips email addresses and phone numbers from generated outreach drafts so private contact details are never invented or persisted.
- **Free-Tier Data Notice:** Google AI Studio free-tier API inputs may be reviewed or used by Google under its free-tier terms. Founders should not paste confidential trade secrets, personal customer PII, or unreleased IP into free-tier inputs. Configuring `LLM_PROVIDER=open_weight` with a local Ollama server keeps prompts entirely on local hardware.
- **Row Level Security:** `backend/app/db/schema.sql` enables Supabase RLS policies scoped to `owner_id` for authenticated multi-user deployments while keeping the Supabase service-role key exclusively on the backend.

## 2. Source Quality & Anti-Hallucination Controls
- **Retrieved-URL Whitelisting:** Every `SourceReference` emitted by an LLM is matched against the exact URLs returned by Tavily in that run. Fabricated URLs are stripped before storage.
- **Confidence Caps & Status Downgrades:** Claims lacking retrieved URLs are forced to `unverified` (`confidence <= 0.35`). Single-source claims are capped at `partially_verified` (`confidence <= 0.72`).
- **No Fabricated Market Sizing or Pricing:** Prompts and post-processing prohibit inventing TAM/SAM/SOM figures or competitor pricing; missing figures are surfaced in `unknowns` and `assumptions`.
- **No Exposed Chain-of-Thought:** Models output concise, evidence-grounded `rationale` strings instead of raw reasoning traces.

## 3. Bias & Limitations
- **Web Index Coverage Bias:** Tavily search results favor English-language, SEO-indexed companies, tech blogs, and well-publicized VCs. Local SMEs, non-English regional competitors, and stealth investors may be underrepresented.
- **Stale Public Pricing / Theses:** Public pricing pages and investor thesis pages can lag behind private commercial terms or current fund deployment cycles.
- **LLM Summarization Bias:** Even grounded summaries can oversimplify nuance in source articles; founders should open the underlying primary URLs (`rel="noopener noreferrer"`) during the Human Review Gate.

## 4. Known Failure Modes & Safe Handling
- **Missing API Keys:** Returns `503 MISSING_API_KEY` cleanly without faking results. Users can explicitly opt into the static demo fixture (`use_demo_fixture=true`), which carries clear non-live warnings everywhere.
- **Free-Tier Quota / Rate Limits (`429`):** Retries transient errors conservatively (up to 2 backoffs), then fails safely with `QUOTA_EXCEEDED` without falling back to any paid model.
- **Network / Timeout Failures:** Captured per agent so `collect_and_validate` transitions the run cleanly to `failed` with a safe error message rather than leaving a stuck run.
- **Input & Execution Safety:** User text is sanitized against HTML/control chars; model-generated code is never executed; external actions (sending emails, payments) are never performed.

## 5. Human Responsibility
FOUNDR is a decision-support tool. The human founder remains solely responsible for validating assumptions with real customers, reviewing primary legal/financial sources, and deciding whether to act on any recommendation.
