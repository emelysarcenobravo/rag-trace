import { CircleAlert, MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { AuthLayout } from '../auth/AuthLayout'
import { useAuth } from '../auth/authContext'
import { INVALID_CREDENTIALS_MESSAGE } from '../auth/supabaseAuthService'
import { useCaptcha } from '../auth/useCaptcha'
import { ROUTES } from '../components/layout/navigation'
import { Button, Card, Heading, Input, Text } from '../components/ui'

/** Matches minimum_password_length in supabase/config.jsonc. */
export const MIN_PASSWORD_LENGTH = 8

type FormMode = 'signIn' | 'signUp'

const COPY: Record<FormMode, { title: string; submit: string; pending: string; switchPrompt: string; switchAction: string }> = {
  signIn: {
    title: 'Sign in',
    submit: 'Sign in',
    pending: 'Signing in…',
    switchPrompt: 'New to RagTrace?',
    switchAction: 'Create an account',
  },
  signUp: {
    title: 'Create your account',
    submit: 'Create account',
    pending: 'Creating account…',
    switchPrompt: 'Already have an account?',
    switchAction: 'Sign in instead',
  },
}

/** Email and password sign-in, with a switch to create an account. */
export function SignInPage() {
  const { state, signIn, signUp } = useAuth()
  const [mode, setMode] = useState<FormMode>('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmEmailSentTo, setConfirmEmailSentTo] = useState<string | null>(null)
  const captcha = useCaptcha()

  // Signed-in accounts don't need this page. Guests and demo visitors may sign
  // in here, which replaces their anonymous session.
  if (state.status === 'signedIn' && state.mode === 'account') {
    return <Navigate to={ROUTES.ask} replace />
  }

  const copy = COPY[mode]
  const passwordTooShort = mode === 'signUp' && password.length > 0 && password.length < MIN_PASSWORD_LENGTH

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (passwordTooShort || (captcha.required && !captcha.token)) return

    setIsSubmitting(true)
    setError(null)
    try {
      if (mode === 'signIn') {
        await signIn(email.trim(), password, captcha.token)
      } else {
        const { needsEmailConfirmation } = await signUp(email.trim(), password, captcha.token)
        if (needsEmailConfirmation) setConfirmEmailSentTo(email.trim())
      }
      // On success the session changes and the redirect above takes over.
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setIsSubmitting(false)
      // Each security-check token works once.
      captcha.reset()
    }
  }

  function switchMode() {
    setMode((current) => (current === 'signIn' ? 'signUp' : 'signIn'))
    setError(null)
  }

  if (confirmEmailSentTo) {
    return (
      <AuthLayout>
        <title>Confirm your email · RagTrace</title>
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <MailCheck aria-hidden="true" className="size-8 text-brand-600" />
          <Heading level={1} className="text-2xl sm:text-2xl">
            Check your email
          </Heading>
          <Text variant="muted">
            We sent a confirmation link to <span className="font-medium text-ink">{confirmEmailSentTo}</span>.
            Open it, then sign in.
          </Text>
          <Button variant="secondary" onClick={() => setConfirmEmailSentTo(null)}>
            Back to sign in
          </Button>
        </Card>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <title>{`${copy.title} · RagTrace`}</title>
      <Card className="p-6 sm:p-8">
        <Heading level={1} className="mb-6 text-2xl sm:text-2xl">
          {copy.title}
        </Heading>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'signUp' ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            hint={mode === 'signUp' ? `At least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
            error={passwordTooShort ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
          />

          {error && (
            <div className="flex flex-col gap-2 rounded-lg border border-danger-700/20 bg-danger-50 p-3 text-sm">
              <p role="alert" className="flex items-start gap-2 text-danger-700">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
              {/* The error can't say whether the account exists (see
                  INVALID_CREDENTIALS_MESSAGE), so offer the likely next step. */}
              {mode === 'signIn' && error === INVALID_CREDENTIALS_MESSAGE && (
                <p className="text-ink">
                  Don't have an account yet?{' '}
                  <button
                    type="button"
                    onClick={switchMode}
                    className="font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand-500"
                  >
                    Create one with this email
                  </button>
                </p>
              )}
            </div>
          )}

          {captcha.widget}
          {captcha.error && !error && (
            <p role="alert" className="flex items-start gap-2 text-sm text-danger-700">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {captcha.error}
            </p>
          )}

          <Button type="submit" disabled={isSubmitting || (captcha.required && !captcha.token)}>
            {isSubmitting ? copy.pending : copy.submit}
          </Button>
        </form>

        <div className="mt-6 flex flex-col gap-2 border-t border-line pt-4 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            {copy.switchPrompt}{' '}
            <button
              type="button"
              onClick={switchMode}
              className="font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand-500"
            >
              {copy.switchAction}
            </button>
          </p>
          <Link
            to={ROUTES.welcome}
            className="font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            Back
          </Link>
        </div>
      </Card>
    </AuthLayout>
  )
}
