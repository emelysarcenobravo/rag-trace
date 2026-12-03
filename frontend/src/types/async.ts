/**
 * The state of data that loads asynchronously (e.g. from the API).
 *
 * Using one "status" field instead of separate isLoading/error/data variables
 * makes impossible combinations (like loading AND error) impossible to write,
 * and TypeScript knows `data` exists only when status is 'success'.
 */
export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; data: T }
