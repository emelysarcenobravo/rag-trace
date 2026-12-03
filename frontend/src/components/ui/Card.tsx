import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Heading, Text } from './Typography'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-xl border border-line bg-surface shadow-sm', className)}
      {...props}
    />
  )
}

export interface CardHeaderProps {
  title: string
  description?: string
  /** Optional element shown on the right, such as a button. */
  action?: ReactNode
}

export function CardHeader({ title, description, action }: CardHeaderProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-col gap-1">
        <Heading level={2}>{title}</Heading>
        {description && <Text variant="muted">{description}</Text>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 py-4', className)} {...props} />
}
