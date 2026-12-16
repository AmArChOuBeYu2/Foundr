-- ==============================================================================
-- FOUNDR Supabase PostgreSQL Schema
-- Tables: projects, research_runs, agent_results, human_reviews, reports
-- Security: UUID PKs, FKs, indexes, RLS enabled; zero API keys stored in DB.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Projects
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NULL,
    name TEXT NOT NULL,
    idea TEXT NOT NULL,
    industry TEXT NOT NULL,
    geography TEXT NOT NULL,
    target_customers TEXT NOT NULL,
    business_stage TEXT NOT NULL,
    budget TEXT NOT NULL,
    qualification_criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_projects_owner_id ON projects (owner_id);

-- 2. Research Runs
CREATE TABLE IF NOT EXISTS research_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    owner_id UUID NULL,
    thread_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL CHECK (
        status IN (
            'pending',
            'running',
            'awaiting_human_review',
            'synthesizing',
            'completed',
            'rejected',
            'failed'
        )
    ),
    is_demo_fixture BOOLEAN NOT NULL DEFAULT FALSE,
    provider TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT '',
    revision_count INTEGER NOT NULL DEFAULT 0,
    error_code TEXT NULL,
    error_message TEXT NULL,
    agent_states JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_research_runs_project_id ON research_runs (project_id);
CREATE INDEX IF NOT EXISTS idx_research_runs_status ON research_runs (status);
CREATE INDEX IF NOT EXISTS idx_research_runs_created_at ON research_runs (created_at DESC);

-- 3. Agent Results
CREATE TABLE IF NOT EXISTS agent_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    research_run_id UUID NOT NULL REFERENCES research_runs(id) ON DELETE CASCADE,
    agent_type TEXT NOT NULL CHECK (agent_type IN ('market', 'competitor', 'leads', 'investor')),
    status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    raw_source_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (research_run_id, agent_type)
);

CREATE INDEX IF NOT EXISTS idx_agent_results_run_id ON agent_results (research_run_id);

-- 4. Human Reviews
CREATE TABLE IF NOT EXISTS human_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    research_run_id UUID NOT NULL REFERENCES research_runs(id) ON DELETE CASCADE,
    owner_id UUID NULL,
    action TEXT NOT NULL CHECK (action IN ('approve', 'edit_and_approve', 'request_revision', 'reject')),
    founder_notes TEXT NOT NULL DEFAULT '',
    revision_targets JSONB NOT NULL DEFAULT '[]'::jsonb,
    approved_finding_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    rejected_finding_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    edited_finding_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_human_reviews_run_id ON human_reviews (research_run_id, decided_at DESC);

-- 5. Reports (only created after explicit human approval)
CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    research_run_id UUID NOT NULL UNIQUE REFERENCES research_runs(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    owner_id UUID NULL,
    approved_by_human BOOLEAN NOT NULL DEFAULT TRUE,
    approval_action TEXT NOT NULL CHECK (approval_action IN ('approve', 'edit_and_approve')),
    approval_timestamp TIMESTAMPTZ NOT NULL,
    is_demo_fixture BOOLEAN NOT NULL DEFAULT FALSE,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_project_id ON reports (project_id);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports (created_at DESC);

-- ==============================================================================
-- Row Level Security (Supabase Auth compatible; backend service role bypasses RLS)
-- ==============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
        ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
        ALTER TABLE research_runs ENABLE ROW LEVEL SECURITY;
        ALTER TABLE agent_results ENABLE ROW LEVEL SECURITY;
        ALTER TABLE human_reviews ENABLE ROW LEVEL SECURITY;
        ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

        DROP POLICY IF EXISTS projects_owner_policy ON projects;
        CREATE POLICY projects_owner_policy ON projects
            FOR ALL USING (auth.uid() = owner_id);

        DROP POLICY IF EXISTS research_runs_owner_policy ON research_runs;
        CREATE POLICY research_runs_owner_policy ON research_runs
            FOR ALL USING (auth.uid() = owner_id);

        DROP POLICY IF EXISTS agent_results_owner_policy ON agent_results;
        CREATE POLICY agent_results_owner_policy ON agent_results
            FOR ALL USING (
                EXISTS (
                    SELECT 1 FROM research_runs r
                    WHERE r.id = agent_results.research_run_id AND r.owner_id = auth.uid()
                )
            );

        DROP POLICY IF EXISTS human_reviews_owner_policy ON human_reviews;
        CREATE POLICY human_reviews_owner_policy ON human_reviews
            FOR ALL USING (auth.uid() = owner_id);

        DROP POLICY IF EXISTS reports_owner_policy ON reports;
        CREATE POLICY reports_owner_policy ON reports
            FOR ALL USING (auth.uid() = owner_id);
    END IF;
END $$;
