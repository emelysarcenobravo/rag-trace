-- Private storage for account holders' uploaded PDFs (Supabase Storage).
--
-- Each file is stored as documents/<user id>/<document id>.pdf. The backend
-- saves and reads files *as the signed-in user* (with their own access
-- token), so the policies below decide what it may do: an account can only
-- touch files in its own folder. Guests (anonymous sign-ins) can't store
-- files at all, because guest PDFs aren't kept. Nobody can list or read
-- another person's folder, and the bucket is never public.
--
-- Supabase only: plain Postgres (CI, end-to-end tests) has no storage schema,
-- so this isn't mirrored in backend/app/db/schema.sql.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('documents', 'documents', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Accounts can add PDFs to their own folder"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'documents'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
        AND (SELECT (auth.jwt() ->> 'is_anonymous')::boolean) IS FALSE
    );

CREATE POLICY "Accounts can read PDFs in their own folder"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'documents'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
        AND (SELECT (auth.jwt() ->> 'is_anonymous')::boolean) IS FALSE
    );

CREATE POLICY "Accounts can delete PDFs in their own folder"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'documents'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
        AND (SELECT (auth.jwt() ->> 'is_anonymous')::boolean) IS FALSE
    );
