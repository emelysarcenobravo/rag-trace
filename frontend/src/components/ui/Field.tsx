import { useId, type ReactNode } from 'react'

/** Accessibility attributes that Field passes to the input it wraps. */
export interface FieldControlProps {
  id: string
  'aria-invalid'?: true
  'aria-describedby'?: string
}

interface FieldProps {
  label: string
  hint?: string
  error?: string
  /** Optional custom id; one is generated when omitted. */
  id?: string
  /** Render function that receives the props the input must spread on itself. */
  children: (controlProps: FieldControlProps) => ReactNode
}

/**
 * Renders a label, the input, and optional hint/error text, and links them
 * together so screen readers announce the label, hint, and error with the input.
 * Used internally by Input and TextArea.
 */
export function Field({ label, hint, error, id, children }: FieldProps) {
  const generatedId = useId()
  const controlId = id ?? generatedId
  const hintId = `${controlId}-hint`
  const errorId = `${controlId}-error`

  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ')

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={controlId} className="text-sm font-medium text-ink">
        {label}
      </label>

      {children({
        id: controlId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy || undefined,
      })}

      {hint && (
        <p id={hintId} className="text-xs text-ink-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-danger-700">
          {error}
        </p>
      )}
    </div>
  )
}
