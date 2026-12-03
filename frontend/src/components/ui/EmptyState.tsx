import type { ReactNode } from 'react'
import { Heading, Text } from './Typography'

export interface EmptyStateProps {
  icon: ReactNode
  title: string
  description?: string
  /** Optional call to action, such as a button. */
  action?: ReactNode
}

/** Friendly placeholder shown when there is nothing to display yet. */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <div
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-600"
      >
        {icon}
      </div>
      <Heading level={3}>{title}</Heading>
      {description && (
        <Text variant="muted" className="max-w-sm">
          {description}
        </Text>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
