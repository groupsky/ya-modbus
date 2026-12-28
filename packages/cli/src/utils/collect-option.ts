/**
 * Commander option parser for flags that can be given more than once.
 * Without it Commander keeps only the last value.
 *
 * @param value - Raw option value from the command line
 * @param previous - Values of the earlier flags, undefined for the first one
 * @returns All values in the given order
 */
export function collectOption(value: string, previous: string[] = []): string[] {
  return [...previous, value]
}
