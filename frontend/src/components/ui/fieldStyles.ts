import { cn } from '../../lib/cn'

/** Shared classes for text inputs and text areas, so both look identical. */
export function fieldControlClasses(hasError: boolean): string {
  return cn(
    'block w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink',
    'placeholder:text-ink-subtle',
    'focus:outline-2 focus:outline-offset-0',
    'disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-subtle',
    hasError
      ? 'border-danger-600 focus:outline-danger-600'
      : 'border-line-strong focus:border-brand-500 focus:outline-brand-500',
  )
}
