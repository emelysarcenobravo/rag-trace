import { ChevronDown } from 'lucide-react'
import type { ComponentPropsWithRef } from 'react'
import { cn } from '../../lib/cn'
import { Field } from './Field'
import { fieldControlClasses } from './fieldStyles'

export interface SelectProps extends Omit<ComponentPropsWithRef<'select'>, 'id'> {
  /** Visible label. Required so every select is accessible. */
  label: string
  hint?: string
  error?: string
  id?: string
}

/** A native <select> styled like Input and TextArea. Pass <option> elements as children. */
export function Select({ label, hint, error, id, className, children, ...props }: SelectProps) {
  return (
    <Field label={label} hint={hint} error={error} id={id}>
      {(controlProps) => (
        <div className="relative">
          <select
            {...props}
            {...controlProps}
            className={cn(
              fieldControlClasses(Boolean(error)),
              'h-10 appearance-none truncate pr-9',
              className,
            )}
          >
            {children}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-subtle"
          />
        </div>
      )}
    </Field>
  )
}
