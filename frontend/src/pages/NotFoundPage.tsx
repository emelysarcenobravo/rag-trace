import { FileQuestion } from 'lucide-react'
import { Link } from 'react-router'
import { ROUTES } from '../components/layout/navigation'
import { Card, EmptyState } from '../components/ui'

/** Shown for any URL that doesn't match a page. */
export function NotFoundPage() {
  return (
    <Card>
      <title>Page not found · RagTrace</title>
      <EmptyState
        icon={<FileQuestion className="size-6" />}
        title="Page not found"
        description="The page you're looking for doesn't exist."
        action={
          <Link
            to={ROUTES.ask}
            className="text-sm font-medium text-brand-600 hover:text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            Go to Ask
          </Link>
        }
      />
    </Card>
  )
}
