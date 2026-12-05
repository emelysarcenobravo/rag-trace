-- Usage limits and guest cleanup.

-- One row per counted action, so limits survive server restarts (the host
-- may sleep or restart at any time) and a site-wide daily cap is possible.
CREATE TABLE IF NOT EXISTS usage_events (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('question', 'upload')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS usage_events_user_kind_time_idx
    ON usage_events (user_id, kind, created_at);

CREATE INDEX IF NOT EXISTS usage_events_kind_time_idx
    ON usage_events (kind, created_at);

-- True for documents uploaded by guests (anonymous sign-ins); cleanup
-- deletes them after GUEST_DOCUMENT_HOURS.
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS owner_is_anonymous BOOLEAN NOT NULL DEFAULT false;

-- Lock these tables against Supabase's public Data API (the publishable key
-- used by the browser). With RLS on and no policies, the API's anon and
-- authenticated roles can't read or change any rows. The backend connects as
-- the tables' owner, which RLS doesn't restrict. Stated explicitly so a new
-- Supabase project created from these migrations is protected too.
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY;
