# Human Judgment & Approval Gate Design

AI research agents accelerate information gathering, **not accountability**. Early-stage founder decisions — choosing a beachhead market, positioning against incumbents, contacting organizations, and selecting investors — carry irreversible reputational and capital costs. FOUNDR enforces human control structurally in LangGraph rather than relying on UI conventions alone.

---

## 1. Where Human Judgment Is Mandatory

1. **Before Strategy Synthesis (`interrupt()` Gate):**
   - LangGraph halts execution inside `human_approval_gate_node` after the 4 parallel research branches finish.
   - `Agent 5 (Strategy Synthesis)` has no incoming edge from any research node; it is reachable **only** from `human_approval_gate_node` when `approval_status` is `"approve"` or `"edit_and_approve"`.

2. **Evaluating Uncertain vs. Verified Claims:**
   - Deterministic grounding flags findings with `0` matching retrieved URLs as `unverified` (capped at 35% confidence) and single-source findings as `partially_verified` (capped at 72% confidence).
   - The Review Gate UI displays these counts prominently at the top of the screen and styles `unverified` cards in rose/amber so founders consciously decide whether to exclude them or convert them into validation experiments.

3. **Four Explicit Founder Actions via `Command(resume=...)`:**
   - **Approve (`approve`):** Accept findings as-is and synthesize the strategic report.
   - **Edit & Approve (`edit_and_approve`):** Modify finding titles, summaries, or lead outreach drafts; attach per-item notes; and reject/exclude weak findings before synthesis runs.
   - **Request Targeted Revision (`request_revision`):** Send written feedback and select specific agent(s) (e.g., only `market`) to re-run with new search queries, returning to a fresh `interrupt()` checkpoint without repeating unaffected agents.
   - **Reject (`reject`):** Terminate the workflow cleanly. No report is synthesized or stored.

4. **Outreach Execution Boundary:**
   - Lead Discovery generates **draft messages only**. Private email addresses and phone numbers are stripped by schema validators, and FOUNDR contains zero email-sending or external action integrations. The founder decides who to contact and executes outreach externally.

---

## 2. Audit Trail

Every review decision creates an immutable `HumanReview` record in `human_reviews` storing:
- Decision action (`approve`, `edit_and_approve`, `request_revision`, `reject`)
- Timestamp (`decided_at`)
- Approved, edited, and rejected finding IDs
- Founder guidance notes (`founder_notes`)

Final `VentureReport` records carry an explicit `approved_by_human`, `approval_action`, and `approval_timestamp` header in both UI views and Markdown/JSON exports.
