import type { ComponentPropsWithRef } from 'react'
import { cn } from '../../lib/cn'
import { Field } from './Field'
import { fieldControlClasses } from './fieldStyles'

export interface TextAreaProps extends Omit<ComponentPropsWithRef<'textarea'>, 'id'> {
  /** Visible label. Required so every text area is accessible. */
  label: string
  hint?: string
  error?: string
  id?: string
}

export function TextArea({ label, hint, error, id, className, rows = 4, ...props }: TextAreaProps) {
  return (
    <Field label={label} hint={hint} error={error} id={id}>
      {(controlProps) => (
        <textarea
          rows={rows}
          {...props}
          {...controlProps}
          className={cn(fieldControlClasses(Boolean(error)), 'resize-y', className)}
        />
      )}
    </Field>
  )
}
