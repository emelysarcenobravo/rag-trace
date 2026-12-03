import type { ComponentPropsWithRef } from 'react'
import { cn } from '../../lib/cn'
import { Field } from './Field'
import { fieldControlClasses } from './fieldStyles'

export interface InputProps extends Omit<ComponentPropsWithRef<'input'>, 'id'> {
  /** Visible label. Required so every input is accessible. */
  label: string
  hint?: string
  error?: string
  id?: string
}

export function Input({ label, hint, error, id, className, ...props }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error} id={id}>
      {(controlProps) => (
        <input
          {...props}
          {...controlProps}
          className={cn(fieldControlClasses(Boolean(error)), 'h-10', className)}
        />
      )}
    </Field>
  )
}
