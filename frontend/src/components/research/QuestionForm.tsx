import { Send } from 'lucide-react'
import type { FormEvent, KeyboardEvent, Ref } from 'react'
import { MAX_QUESTION_LENGTH } from '../../types/question'
import { Button, TextArea } from '../ui'

export interface QuestionFormProps {
  value: string
  onChange: (value: string) => void
  onSubmit: (question: string) => void
  /** True while an answer is loading; asking again waits until it finishes. */
  isAsking: boolean
  textareaRef?: Ref<HTMLTextAreaElement>
}

/** Show the character counter once the question gets close to the limit. */
const COUNTER_THRESHOLD = MAX_QUESTION_LENGTH - 500

export function QuestionForm({ value, onChange, onSubmit, isAsking, textareaRef }: QuestionFormProps) {
  const canSubmit = value.trim().length > 0 && !isAsking

  function submit() {
    if (canSubmit) onSubmit(value.trim())
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter asks; Shift+Enter adds a new line. isComposing skips Enter presses
    // that confirm a character in IME keyboards (e.g. Japanese or Chinese input).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  const hint = [
    'Enter to ask, Shift+Enter for a new line. Each question is answered on its own.',
    value.length >= COUNTER_THRESHOLD ? `${value.length} / ${MAX_QUESTION_LENGTH} characters.` : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3">
      <div className="flex-1">
        <TextArea
          ref={textareaRef}
          label="Your question"
          name="question"
          rows={2}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={MAX_QUESTION_LENGTH}
          placeholder="Ask a question about your documents…"
          hint={hint}
        />
      </div>
      {/* sm:mb-6 lines the button up with the text box rather than the hint below it. */}
      <Button type="submit" icon={<Send className="size-4" />} disabled={!canSubmit} className="sm:mb-6">
        {isAsking ? 'Answering…' : 'Ask'}
      </Button>
    </form>
  )
}
