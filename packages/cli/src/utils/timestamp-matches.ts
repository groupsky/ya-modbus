/** How much later a clock that runs may be when it is read back after a write */
export const MAX_CLOCK_ADVANCE_SECONDS = 5

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/

/**
 * Check a timestamp that is read back after a write. The clock of the device can run on between
 * the write and the read, so a value up to MAX_CLOCK_ADVANCE_SECONDS later is good too.
 *
 * @param readBack - Value read from the device
 * @param written - Value written to the device
 * @returns True if the write worked
 */
export function timestampMatches(readBack: unknown, written: unknown): boolean {
  if (readBack === written) return true
  if (typeof readBack !== 'string' || typeof written !== 'string') return false

  const readBackParts = DATE_TIME.exec(readBack)
  const writtenParts = DATE_TIME.exec(written)
  if (!readBackParts || !writtenParts) return false

  // A time without an offset is the local time of the device, which has no known distance to a
  // time with an offset
  const hasOffset = writtenParts[1] !== undefined
  if ((readBackParts[1] !== undefined) !== hasOffset) return false

  // Two times without an offset are both read as UTC, so the daylight saving time of this
  // computer does not change the distance between them
  const zone = hasOffset ? '' : 'Z'
  const advanceMs = Date.parse(readBack + zone) - Date.parse(written + zone)
  return advanceMs >= 0 && advanceMs <= MAX_CLOCK_ADVANCE_SECONDS * 1000
}
