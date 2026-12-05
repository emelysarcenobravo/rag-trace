import { ScanSearch } from 'lucide-react'
import type { ReactNode } from 'react'

/** The centered frame around the welcome and sign-in pages (no app navigation). */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-canvas px-4 py-10 sm:py-16">
      <div className="mb-8 flex items-center gap-2">
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-lg bg-brand-600 text-white"
        >
          <ScanSearch className="size-5" />
        </span>
        <span className="text-lg font-semibold tracking-tight text-ink">RagTrace</span>
      </div>
      <div className="w-full max-w-xl">{children}</div>
    </main>
  )
}
