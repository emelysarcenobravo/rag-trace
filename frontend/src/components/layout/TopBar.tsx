import { Menu, ScanSearch } from 'lucide-react'
import type { Ref } from 'react'
import { Button } from '../ui'
import { AccountMenu } from './AccountMenu'

export interface TopBarProps {
  isNavOpen: boolean
  onMenuClick: () => void
  /** Lets AppShell return focus to the menu button when the mobile nav closes. */
  menuButtonRef?: Ref<HTMLButtonElement>
}

export function TopBar({ isNavOpen, onMenuClick, menuButtonRef }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6">
      {/* Only shown on small screens; on md+ the sidebar is always visible. */}
      <Button
        ref={menuButtonRef}
        variant="ghost"
        size="sm"
        className="-ml-2 md:hidden"
        aria-label="Open navigation"
        aria-expanded={isNavOpen}
        aria-controls="mobile-navigation"
        onClick={onMenuClick}
        icon={<Menu className="size-5" />}
      />

      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white"
        >
          <ScanSearch className="size-4" />
        </span>
        <span className="text-base font-semibold tracking-tight text-ink">RagTrace</span>
      </div>

      <AccountMenu />
    </header>
  )
}
