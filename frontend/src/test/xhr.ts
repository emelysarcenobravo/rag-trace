import { vi } from 'vitest'

type Handler = ((event: ProgressEvent) => void) | null

/**
 * A stand-in for the browser's XMLHttpRequest, used by uploadDocument.
 * Tests drive it by hand: report upload progress, then respond or fail.
 */
export class FakeXhr {
  /** Every request created since the test started, newest last. */
  static instances: FakeXhr[] = []

  method = ''
  url = ''
  headers: Record<string, string> = {}
  body: unknown = null
  status = 0
  responseText = ''

  onload: Handler = null
  onerror: Handler = null
  upload: { onprogress: Handler; onload: Handler } = { onprogress: null, onload: null }

  constructor() {
    FakeXhr.instances.push(this)
  }

  open(method: string, url: string) {
    this.method = method
    this.url = url
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }

  send(body: unknown) {
    this.body = body
  }

  /** The file sent in the "file" form field. */
  get sentFile(): File {
    return (this.body as FormData).get('file') as File
  }

  /** Reports that `loaded` of `total` bytes have been sent. */
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total } as ProgressEvent)
    if (loaded === total) this.upload.onload?.({} as ProgressEvent)
  }

  /** Finishes the request with a status and a JSON (or raw text) body. */
  respond(status: number, body: unknown) {
    this.status = status
    this.responseText = typeof body === 'string' ? body : JSON.stringify(body)
    this.onload?.({} as ProgressEvent)
  }

  /** Fails like a request that got no response (server down, CORS, offline). */
  failNetwork() {
    this.onerror?.({} as ProgressEvent)
  }
}

/** Installs FakeXhr as the global XMLHttpRequest for the current test. */
export function installFakeXhr() {
  FakeXhr.instances = []
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  return {
    /** The most recent request. */
    last: () => {
      const request = FakeXhr.instances.at(-1)
      if (!request) throw new Error('No upload request was made.')
      return request
    },
    count: () => FakeXhr.instances.length,
    /** Waits until uploadDocument has opened its request (it first fetches the token). */
    started: () =>
      vi.waitFor(() => {
        if (FakeXhr.instances.length === 0) throw new Error('No upload request yet.')
      }),
  }
}

/** A PDF-looking File (starts with "%PDF-"). */
export function makePdfFile(name = 'report.pdf', content = '%PDF-1.7 test content'): File {
  return new File([content], name, { type: 'application/pdf' })
}
