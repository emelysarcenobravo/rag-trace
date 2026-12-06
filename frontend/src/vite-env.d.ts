/// <reference types="vite/client" />

// Types for the VITE_* environment variables this app reads.
// Reminder: every VITE_* value is bundled into browser code and is public.
interface ImportMetaEnv {
  /** Base URL of the RagTrace FastAPI backend, e.g. http://localhost:8000 */
  readonly VITE_API_BASE_URL?: string
  /** Supabase project URL, e.g. http://127.0.0.1:54321 locally */
  readonly VITE_SUPABASE_URL?: string
  /** Supabase publishable (anon) key. Public by design; never the secret key. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Cloudflare Turnstile site key (public). Unset turns bot protection off. */
  readonly VITE_TURNSTILE_SITE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
