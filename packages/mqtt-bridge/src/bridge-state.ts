import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { z } from 'zod'

import type { Logger } from './types.js'

const STATE_FILE = 'bridge-state.json'

const selectionSchema = z.strictObject({
  deviceId: z.string(),
  /** The USB identity in the config when the adapter was selected, see serialPortKey() */
  configured: z.string(),
  selected: z.union([
    z.strictObject({ location: z.string().min(1) }),
    z.strictObject({ serialNumber: z.string().min(1) }),
  ]),
})

const stateSchema = z.strictObject({
  version: z.literal(1),
  adapters: z.array(selectionSchema),
})

/** The adapter that was selected for a device */
export type AdapterSelection = z.infer<typeof selectionSchema>

/** Keeps the selected adapters, in a file when there is a state directory */
export interface AdapterSelections {
  get: (deviceId: string) => AdapterSelection | undefined
  /**
   * Store the selection of a device, or delete it. Throws when the file cannot be written, and then
   * nothing is changed.
   */
  set: (deviceId: string, selection: AdapterSelection | undefined) => void
  /** Delete the selection of a device. When the file cannot be written, it is still not used. */
  drop: (deviceId: string) => void
  /** False without a state directory: the selections are lost when the process ends */
  readonly persistent: boolean
}

/** Read the file. A file that cannot be used is not an error: the bridge must start without it. */
function readState(path: string, logger: Logger): Map<string, AdapterSelection> {
  let content: string
  try {
    content = readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn(`Cannot read the selected adapters: ${(error as Error).message}`)
    }
    return new Map()
  }
  try {
    const { adapters } = stateSchema.parse(JSON.parse(content))
    return new Map(adapters.map((selection) => [selection.deviceId, selection]))
  } catch {
    logger.warn(`${path} is not a valid state file, the bridge ignores the selected adapters in it`)
    return new Map()
  }
}

/** Replace the file in one step, so that a crash or a power loss leaves the old or the new one */
function writeState(dir: string, selections: ReadonlyMap<string, AdapterSelection>): void {
  mkdirSync(dir, { recursive: true })
  const path = join(dir, STATE_FILE)
  const temporary = `${path}.tmp`
  const file = openSync(temporary, 'w', 0o600)
  try {
    const state = { version: 1, adapters: [...selections.values()] }
    writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
    fsyncSync(file)
  } finally {
    closeSync(file)
  }
  renameSync(temporary, path)
}

export function createAdapterSelections(
  stateDir: string | undefined,
  logger: Logger
): AdapterSelections {
  // Read when a device needs it: most configs have no USB identity
  let loaded: Map<string, AdapterSelection> | undefined
  const load = (): Map<string, AdapterSelection> =>
    (loaded ??=
      stateDir === undefined
        ? new Map<string, AdapterSelection>()
        : readState(join(stateDir, STATE_FILE), logger))

  return {
    persistent: stateDir !== undefined,
    get: (deviceId) => load().get(deviceId),
    set(deviceId, selection) {
      const changed = new Map(load())
      if (selection) changed.set(deviceId, selection)
      else changed.delete(deviceId)
      if (stateDir !== undefined) writeState(stateDir, changed)
      loaded = changed
    },
    drop(deviceId) {
      const current = load()
      current.delete(deviceId)
      try {
        if (stateDir !== undefined) writeState(stateDir, current)
      } catch (error) {
        logger.warn(`Cannot delete a selected adapter: ${(error as Error).message}`)
      }
    },
  }
}
