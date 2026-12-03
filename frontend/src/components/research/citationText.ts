/** True if the text has something other than whitespace. */
export function hasText(value: string): boolean {
  return value.trim().length > 0
}

/**
 * The filename to show for a cited or retrieved passage. The backend always
 * sends one, but if it were ever blank we say so instead of making one up.
 */
export function describeFilename(filename: string): { text: string; known: boolean } {
  return hasText(filename)
    ? { text: filename, known: true }
    : { text: 'Filename not available', known: false }
}
