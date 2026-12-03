/**
 * Joins CSS class names, skipping falsy values.
 *
 * Example: cn('px-4', isActive && 'bg-brand-50') -> 'px-4 bg-brand-50' or 'px-4'
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}
