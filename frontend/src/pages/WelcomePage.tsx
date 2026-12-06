import { CircleAlert, FlaskConical, LogIn, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { AuthLayout } from '../auth/AuthLayout'
import { useAuth } from '../auth/authContext'
import type { AnonymousWorkspace } from '../auth/authService'
import { useCaptcha } from '../auth/useCaptcha'
import { ROUTES } from '../components/layout/navigation'
import { Button, Card, Heading, Text } from '../components/ui'

interface ChoiceProps {
  icon: ReactNode
  title: string
  description: string
  action: ReactNode
}

function Choice({ icon, title, description, action }: ChoiceProps) {
  return (
    <li>
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600"
          >
            {icon}
          </span>
          <div className="flex flex-col gap-0.5">
            <Heading level={2} className="text-base">
              {title}
            </Heading>
            <Text variant="muted">{description}</Text>
          </div>
        </div>
        <div className="shrink-0 sm:ml-4">{action}</div>
      </Card>
    </li>
  )
}

/** First screen for signed-out visitors: try the demo, continue as a guest, or sign in. */
export function WelcomePage() {
  const { state, startAnonymous } = useAuth()
  const [pending, setPending] = useState<AnonymousWorkspace | null>(null)
  const [error, setError] = useState<string | null>(null)
  const captcha = useCaptcha()

  if (state.status === 'signedIn') return <Navigate to={ROUTES.ask} replace />

  // With bot protection on, the demo and guest buttons wait for the check to pass.
  const startDisabled = pending !== null || (captcha.required && !captcha.token)

  async function start(workspace: AnonymousWorkspace) {
    setPending(workspace)
    setError(null)
    try {
      // On success the session changes and the redirect above takes over.
      await startAnonymous(workspace, captcha.token)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setPending(null)
      // Each security-check token works once.
      captcha.reset()
    }
  }

  return (
    <AuthLayout>
      <title>Welcome · RagTrace</title>
      <div className="mb-6 flex flex-col gap-2 text-center">
        <Heading level={1}>Ask your documents, check every answer</Heading>
        <Text variant="muted">
          RagTrace answers questions from PDFs and shows the page and passage behind every claim.
        </Text>
      </div>

      {(error ?? captcha.error) && (
        <p
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-danger-700/20 bg-danger-50 p-3 text-sm text-danger-700"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error ?? captcha.error}
        </p>
      )}

      <ul aria-label="Ways to use RagTrace" className="flex flex-col gap-3">
        <Choice
          icon={<FlaskConical className="size-5" />}
          title="Try the demo"
          description="Ask questions about sample documents. Nothing to set up."
          action={
            <Button onClick={() => start('demo')} disabled={startDisabled}>
              {pending === 'demo' ? 'Starting…' : 'Try the demo'}
            </Button>
          }
        />
        <Choice
          icon={<UserRound className="size-5" />}
          title="Continue as a guest"
          description="Upload your own PDFs without signing up. Your workspace stays in this browser."
          action={
            <Button variant="secondary" onClick={() => start('guest')} disabled={startDisabled}>
              {pending === 'guest' ? 'Starting…' : 'Continue as guest'}
            </Button>
          }
        />
        <Choice
          icon={<LogIn className="size-5" />}
          title="Sign in or create an account"
          description="Keep your documents and use them on any device."
          action={
            <Link
              to={ROUTES.signIn}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
            >
              Sign in
            </Link>
          }
        />
      </ul>

      {captcha.widget && (
        <div className="mt-4 flex flex-col items-center gap-1">
          {captcha.widget}
          <Text variant="muted" className="text-xs">
            A quick security check keeps bots out of the demo and guest workspaces.
          </Text>
        </div>
      )}
    </AuthLayout>
  )
}
