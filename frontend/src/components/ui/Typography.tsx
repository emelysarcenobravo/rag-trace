import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type HeadingLevel = 1 | 2 | 3

export interface HeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  /** Semantic level: renders <h1>, <h2>, or <h3> with a matching size. */
  level?: HeadingLevel
}

const headingClasses: Record<HeadingLevel, string> = {
  1: 'text-2xl font-semibold tracking-tight sm:text-3xl',
  2: 'text-lg font-semibold tracking-tight',
  3: 'text-base font-semibold',
}

export function Heading({ level = 2, className, ...props }: HeadingProps) {
  const Tag = `h${level}` as const
  return <Tag className={cn('text-ink', headingClasses[level], className)} {...props} />
}

type TextVariant = 'body' | 'muted' | 'small'

export interface TextProps extends HTMLAttributes<HTMLParagraphElement> {
  variant?: TextVariant
}

const textClasses: Record<TextVariant, string> = {
  body: 'text-sm text-ink',
  muted: 'text-sm text-ink-muted',
  small: 'text-xs text-ink-subtle',
}

export function Text({ variant = 'body', className, ...props }: TextProps) {
  return <p className={cn(textClasses[variant], className)} {...props} />
}
