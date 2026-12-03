/**
 * The HTML id of a citation card, so "[1]" in an answer can link to it.
 * Includes the turn id because several answers can each have a source 1.
 */
export function citationAnchorId(turnId: string, source: number): string {
  return `${turnId}-source-${source}`
}
