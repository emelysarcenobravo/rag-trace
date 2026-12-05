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
 *   While it's open, the rest of the page is `inert`: it can't be clicked or
 *   reached with Tab, so keyboard focus stays inside the menu.
 */
export function AppShell() {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  // Set when the menu closes, so focus can go back to the menu button.
  const restoreFocusRef = useRef(false)

  function closeMobileNav() {
    restoreFocusRef.current = true
    setIsMobileNavOpen(false)
  }

  // Return keyboard focus to the menu button after the menu has closed. This
  // runs after the render that removes `inert`; an inert button can't be focused.
  useEffect(() => {
    if (!isMobileNavOpen && restoreFocusRef.current) {
      restoreFocusRef.current = false
      menuButtonRef.current?.focus()
    }
  }, [isMobileNavOpen])

  useEffect(() => {
    if (!isMobileNavOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeMobileNav()
    }

    // On wide screens (Tailwind's md breakpoint, 48rem) the menu is hidden, so
    // close it if the window grows (e.g. a phone is rotated). Otherwise the page
    // would stay inert with no visible menu to close.
    const wideScreen = window.matchMedia?.('(min-width: 48rem)')
    function handleScreenChange() {
      if (wideScreen?.matches) setIsMobileNavOpen(false)
    }
    handleScreenChange()

    document.addEventListener('keydown', handleKeyDown)
    wideScreen?.addEventListener('change', handleScreenChange)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      wideScreen?.removeEventListener('change', handleScreenChange)
    }
  }, [isMobileNavOpen])

  return (
    <div className="min-h-screen">
      <div inert={isMobileNavOpen}>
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
