
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL,
    storage_path TEXT,
    status TEXT NOT NULL DEFAULT 'uploaded'
        CHECK (status IN ('uploaded', 'processing', 'completed', 'failed')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    document_id UUID NOT NULL
        REFERENCES documents(id)
        ON DELETE CASCADE,

    content TEXT NOT NULL,
    embedding VECTOR(384),
    page_number INTEGER,
    chunk_index INTEGER NOT NULL,

    created_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx
ON document_chunks
USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS document_chunks_document_id_idx
ON document_chunks(document_id);

ALTER TABLE documents
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'uploaded'
CHECK (status IN ('uploaded', 'processing', 'completed', 'failed'));

-- Private documents (mirrors supabase/migrations/20261205000000_document_ownership.sql).
ALTER TABLE documents ADD COLUMN IF NOT EXISTS owner_id UUID;

ALTER TABLE documents ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS documents_owner_id_idx ON documents(owner_id);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'documents_owner_or_demo'
    ) THEN
        ALTER TABLE documents
            ADD CONSTRAINT documents_owner_or_demo
            CHECK (is_demo OR owner_id IS NOT NULL) NOT VALID;
    END IF;
END $$;

-- Usage limits and guest cleanup (mirrors supabase/migrations/20261205010000_usage_limits_and_guest_cleanup.sql).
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
