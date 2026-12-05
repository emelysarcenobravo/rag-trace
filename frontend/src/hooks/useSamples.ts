import { useEffect, useState } from 'react'
import { listSamples } from '../api/demo'
import type { SampleDocument } from '../types/document'

/** Any function that returns the sample documents (listSamples in the app; fakes in tests). */
export type SamplesLoader = () => Promise<SampleDocument[]>

/**
 * Credits and example questions for the public-domain sample documents,
 * keyed by filename. Empty while loading or if loading fails: they're an
 * extra, so a failure never blocks the page.
 *
 * Pass a stable loader (the default is defined at module level).
 */
export function useSamples(loader: SamplesLoader = listSamples): ReadonlyMap<string, SampleDocument> {
  const [samples, setSamples] = useState<ReadonlyMap<string, SampleDocument>>(new Map())

  useEffect(() => {
    let ignore = false
    loader().then(
      (loaded) => {
        if (!ignore) setSamples(new Map(loaded.map((sample) => [sample.filename, sample])))
      },
      () => {
        // Leave the map empty; pages fall back to their generic text.
      },
    )
    return () => {
      ignore = true
    }
  }, [loader])

  return samples
}
