import { NavLink } from 'react-router'
import { cn } from '../../lib/cn'
import { Text } from '../ui'
import { NAV_ITEMS } from './navigation'

export interface SidebarProps {
  /** Called after a link is clicked; used to close the mobile menu. */
  onNavigate?: () => void
}

export function Sidebar({ onNavigate }: SidebarProps) {
  return (
    <div className="flex h-full flex-col justify-between gap-6 p-3">
      <nav aria-label="Main navigation">
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              {/*
                NavLink is a real <a href> link. It knows whether its URL matches the
                current page, and then sets aria-current="page" automatically.
              */}
              <NavLink
                to={to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-ink-muted hover:bg-canvas hover:text-ink',
                  )
                }
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <Text variant="small" className="px-3">
        Answers are grounded in your uploaded PDFs, with page citations.
      </Text>
    </div>
  )
}
