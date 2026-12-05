import { FileText, MessageSquareText, type LucideIcon } from 'lucide-react'

/** URL paths for each page. Use these instead of typing paths by hand. */
export const ROUTES = {
  ask: '/ask',
  documents: '/documents',
  /** Shown to signed-out visitors: demo, guest, or account. */
  welcome: '/welcome',
  signIn: '/sign-in',
} as const

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: ROUTES.ask, label: 'Ask', icon: MessageSquareText },
  { to: ROUTES.documents, label: 'Documents', icon: FileText },
]
