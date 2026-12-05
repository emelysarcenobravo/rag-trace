import { AuthLayout } from './AuthLayout'

/**
 * Shown instead of the app when the Supabase settings are missing, so a
 * developer sees what to set rather than a blank page.
 */
export function AuthNotConfigured() {
  return (
    <AuthLayout>
      <title>Setup needed · RagTrace</title>
      <div role="alert" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-6 text-sm text-ink-muted">
        <h1 className="text-lg font-semibold text-ink">Sign-in isn't configured</h1>
        <p>
          Set <code className="font-mono text-ink">VITE_SUPABASE_URL</code> and{' '}
          <code className="font-mono text-ink">VITE_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
          <code className="font-mono text-ink">frontend/.env.local</code> (see{' '}
          <code className="font-mono text-ink">frontend/.env.example</code>), then restart{' '}
          <code className="font-mono text-ink">npm run dev</code>.
        </p>
        <p>Use the publishable (anon) key only, never the secret key.</p>
      </div>
    </AuthLayout>
  )
}
