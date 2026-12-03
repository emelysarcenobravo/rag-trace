import { Heading, Text } from '../ui'

export interface PageHeaderProps {
  title: string
  description?: string
}

/** Consistent title block at the top of every page. */
export function PageHeader({ title, description }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-1">
      <Heading level={1}>{title}</Heading>
      {description && <Text variant="muted">{description}</Text>}
    </div>
  )
}
