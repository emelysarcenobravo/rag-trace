import { MessageCircleQuestion, Send } from 'lucide-react'
import type { FormEvent } from 'react'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, Card, CardContent, CardHeader, EmptyState, Text, TextArea } from '../components/ui'

/**
 * Layout placeholder for asking questions.
 * Not connected to the backend yet; that comes in a later milestone.
 */
export function AskPage() {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
  }

  return (
    <>
      <PageHeader
        title="Ask your documents"
        description="Ask a question and get an answer grounded in your uploaded PDFs."
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Ask a question" />
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <TextArea
                label="Question"
                name="question"
                placeholder="e.g. What are the key findings in the report?"
                hint="Answers include the source document and page number."
                maxLength={4000}
              />
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Text variant="small">Question answering is not connected yet.</Text>
                <Button type="submit" icon={<Send className="size-4" />} disabled>
                  Ask
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <EmptyState
            icon={<MessageCircleQuestion className="size-6" />}
            title="No answer yet"
            description="Your answer and its source excerpts will appear here."
          />
        </Card>
      </div>
    </>
  )
}
