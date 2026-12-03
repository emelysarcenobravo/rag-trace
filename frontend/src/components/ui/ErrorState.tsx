import { CircleAlert, RotateCw } from 'lucide-react'
import { Button } from './Button'
import { Heading, Text } from './Typography'

export interface ErrorStateProps {
  title?: string
  message: string
  /** When provided, shows a "Try again" button that calls this function. */
  onRetry?: () => void
}

/**
 * Shown when something fails to load. role="alert" makes screen readers
 * announce the error as soon as it appears.
 */
export function ErrorState({ title = 'Something went wrong', message, onRetry }: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <div
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-danger-50 text-danger-600"
      >
        <CircleAlert className="size-6" />
      </div>
      <Heading level={3}>{title}</Heading>
      <Text variant="muted" className="max-w-sm">
        {message}
      </Text>
      {onRetry && (
        <Button
          variant="secondary"
          className="mt-2"
          icon={<RotateCw className="size-4" />}
          onClick={onRetry}
        >
          Try again
        </Button>
      )}
    </div>
  )
}
