-- Private documents: every document belongs to a Supabase user, except the
-- shared demo documents that everyone can read.
--
-- owner_id deliberately has no foreign key to auth.users: CI and the
-- end-to-end tests run on plain Postgres, which has no auth schema.

ALTER TABLE documents ADD COLUMN IF NOT EXISTS owner_id UUID;

ALTER TABLE documents ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS documents_owner_id_idx ON documents(owner_id);

-- New documents must be owned or be demo documents. NOT VALID: documents that
-- existed before this migration (with no owner) are not checked; they stay
-- hidden until claimed (backend/scripts/claim_documents.py).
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
