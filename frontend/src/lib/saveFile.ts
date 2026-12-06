/**
 * Saves a file the app already has in memory (e.g. a downloaded PDF) to the
 * user's computer, the same way clicking a download link would.
 */
export function saveFile(file: Blob, filename: string): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // Free the memory once the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
