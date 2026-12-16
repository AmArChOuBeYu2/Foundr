"""Tests for Pydantic v2 schema validation, sanitization, and URL/contact safety."""

import pytest
from pydantic import ValidationError

from app.core.security import strip_private_contacts
from app.schemas import (
    FindingReviewEdit,
    HumanReview,
    InvestorRecord,
    LeadRecord,
    LeadReviewEdit,
    ResearchFinding,
    ReviewDecisionRequest,
    SourceReference,
    VentureInput,
)


def test_venture_input_sanitizes_html_and_control_chars():
    venture = VentureInput(
        name="  <b>Foundr</b>\x00 Test  ",
        idea="<script>alert(1)</script> Build a B2B compliance assistant for logistics teams.",
        industry="Logistics SaaS",
        geography="France",
        target_customers="Mid-market freight forwarders",
    )
    assert "<script>" not in venture.idea
    assert "<b>" not in venture.name
    assert "\x00" not in venture.name
    assert venture.name == "Foundr Test"


def test_source_reference_rejects_javascript_urls():
    with pytest.raises(ValidationError):
        SourceReference(url="javascript:alert(1)", title="Malicious link")


def test_lead_record_strips_private_emails_and_phones():
    lead = LeadRecord(
        organization_name="Northstar Logistics",
        public_website="https://northstar.example.com",
        industry_fit="Logistics operator",
        qualification_score=82,
        outreach_draft="Reach out to jane.doe@northstar.example.com or +1 (555) 234-5678 for pilot.",
    )
    assert "jane.doe@northstar.example.com" not in lead.outreach_draft
    assert "234-5678" not in lead.outreach_draft
    assert "[CONTACT_REDACTED_USE_PUBLIC_WEBSITE]" in lead.outreach_draft


def test_private_contact_redaction_preserves_year_ranges_and_dates():
    text = (
        "In 2025-2026 (published 2026-03-10), contact us via website instead of "
        "555-234-5678, +33 6 12 34 56 78, 06.12.34.56.78, or 06-12-34-56-78."
    )
    cleaned = strip_private_contacts(text)
    assert "2025-2026" in cleaned
    assert "2026-03-10" in cleaned
    assert "555-234-5678" not in cleaned
    assert "+33 6 12 34 56 78" not in cleaned
    assert "06.12.34.56.78" not in cleaned
    assert "06-12-34-56-78" not in cleaned


def test_review_edits_sanitize_html_strip_contacts_and_dedupe_targets():
    f_edit = FindingReviewEdit(
        finding_id="f1",
        decision="edited",
        edited_title="<script>x</script>Clean Title",
        edited_summary="<b>Summary</b> updated",
        founder_note="<i>Note</i>",
    )
    assert f_edit.edited_title == "x Clean Title"
    assert "<b>" not in (f_edit.edited_summary or "")
    assert "<i>" not in (f_edit.founder_note or "")

    with pytest.raises(ValidationError):
        FindingReviewEdit(finding_id="f1", decision="edited", edited_title="ab")
    with pytest.raises(ValidationError):
        FindingReviewEdit(finding_id="f1", decision="edited", edited_summary="Too short")

    l_edit = LeadReviewEdit(
        lead_id="l1",
        decision="edited",
        edited_outreach_draft="<b>Hello</b> email me at secret@test.com",
    )
    assert "<b>" not in (l_edit.edited_outreach_draft or "")
    assert "secret@test.com" not in (l_edit.edited_outreach_draft or "")

    req = ReviewDecisionRequest(action="request_revision", revision_targets=["market", "market", "leads"])
    assert req.revision_targets == ["market", "leads"]


def test_research_finding_and_investor_confidence_bounds():
    finding = ResearchFinding(
        agent_type="market",
        title="Supply chain delays",
        summary="Public surveys note supplier verification bottlenecks.",
        confidence_score=0.72,
        evidence_status="partially_verified",
    )
    assert finding.confidence_score == 0.72

    with pytest.raises(ValidationError):
        InvestorRecord(
            firm_name="Seed Fund",
            fit_rationale="Aligned with seed stage B2B.",
            confidence_score=1.4,
        )

    review = HumanReview(
        research_run_id="11111111-1111-1111-1111-111111111111",
        action="approve",
        founder_notes="Looks solid",
    )
    assert review.action == "approve"
