import { useCallback, useEffect, useState } from 'react'
import type { AsyncState } from '../types/async'
import type { DocumentSummary } from '../types/document'

/** Any function that returns the document list: mock data today, the API later. */
export type DocumentsLoader = () => Promise<DocumentSummary[]>

const FALLBACK_ERROR_MESSAGE = 'Something went wrong while loading documents.'

/**
 * Loads documents with `loader` and tracks loading/error/success state.
 *
 * Pass a stable function (defined outside the component, or wrapped in
 * useMemo/useCallback). A new function on every render would reload forever.
 */
export function useDocuments(loader: DocumentsLoader) {
  const [state, setState] = useState<AsyncState<DocumentSummary[]>>({ status: 'loading' })
  // Changing this number re-runs the effect below, which reloads the data.
  const [reloadCount, setReloadCount] = useState(0)

  // If a different loader is passed in, show loading again right away instead of
  // briefly showing the previous loader's results. (React's recommended pattern
  // for resetting state when a prop changes.)
  const [currentLoader, setCurrentLoader] = useState(() => loader)
  if (loader !== currentLoader) {
    setCurrentLoader(() => loader)
    setState({ status: 'loading' })
  }

  useEffect(() => {
    // If the component unmounts or reloads before the request finishes, ignore
    // the old result so it can't overwrite newer state.
    let ignore = false

    loader().then(
      (documents) => {
        if (!ignore) setState({ status: 'success', data: documents })
      },
      (error: unknown) => {
        if (!ignore) {
          setState({
            status: 'error',
            error: error instanceof Error ? error.message : FALLBACK_ERROR_MESSAGE,
          })
        }
      },
    )

    return () => {
      ignore = true
    }
  }, [loader, reloadCount])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setReloadCount((count) => count + 1)
  }, [])

  return { state, reload }
}
