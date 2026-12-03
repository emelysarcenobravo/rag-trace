import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Outlet } from 'react-router'
import { Button } from '../ui'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

/**
 * Page frame: top bar, sidebar navigation, and main content area.
 * Used as a layout route: <Outlet /> renders whichever page matches the URL.
 *
 * - md screens and up: the sidebar is always visible on the left.
 * - Small screens: the sidebar is hidden behind a menu button and opens as a
 *   slide-over panel that closes on Escape, backdrop click, or navigation.
 */
export function AppShell() {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  function closeMobileNav() {
    setIsMobileNavOpen(false)
    // Return keyboard focus to where the user was before opening the menu.
    menuButtonRef.current?.focus()
  }

  useEffect(() => {
    if (!isMobileNavOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsMobileNavOpen(false)
        menuButtonRef.current?.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isMobileNavOpen])

  return (
    <div className="min-h-screen">
      {/* Lets keyboard users jump past the navigation. Visible only when focused. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow"
      >
        Skip to main content
      </a>

      <TopBar
        isNavOpen={isMobileNavOpen}
        onMenuClick={() => setIsMobileNavOpen(true)}
        menuButtonRef={menuButtonRef}
      />

      <div className="flex">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 border-r border-line bg-surface md:block">
          <Sidebar />
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            <Outlet />
          </div>
        </main>
      </div>

      {isMobileNavOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            tabIndex={-1}
            className="absolute inset-0 bg-ink/40"
            onClick={closeMobileNav}
          />
          <div
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-surface shadow-xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <span className="text-base font-semibold text-ink">Menu</span>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Close navigation"
                onClick={closeMobileNav}
                icon={<X className="size-5" />}
                autoFocus
              />
            </div>
            <Sidebar onNavigate={closeMobileNav} />
          </div>
        </div>
      )}
    </div>
  )
}
