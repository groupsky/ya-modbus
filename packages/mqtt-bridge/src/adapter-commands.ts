import { z } from 'zod'

import type { AdapterSelector, Logger, MqttMessage } from './types.js'

// No control characters: the name is written to the log
const name = z
  .string()
  .max(255)
  .regex(/^\P{Cc}+$/u)
const commandSchema = z.union([
  z.strictObject({ location: name }),
  z.strictObject({ path: name }),
  z.strictObject({ reset: z.literal(true) }),
])

type AdapterCommand = z.infer<typeof commandSchema>

/** Command to select the adapter of a device: a JSON object with exactly one known key */
function parseAdapterCommand(payload: Buffer): AdapterCommand {
  let value: unknown
  try {
    value = JSON.parse(payload.toString())
  } catch {
    throw new Error('The message is not valid JSON')
  }
  const result = commandSchema.safeParse(value)
  if (!result.success) {
    throw new Error(
      'The message must be a JSON object with one of "location": "<name>", "path": "<path>" ' +
        'and "reset": true'
    )
  }
  return result.data
}

interface AdapterCommandOptions {
  select: (deviceId: string, adapter: AdapterSelector | null) => Promise<void>
  publishResult: (result: Record<string, unknown>) => void
  logger: Logger
}

/** Handle a message on the topic `{deviceId}/adapter/set`. Never rejects. */
export async function handleAdapterCommand(
  deviceId: string,
  message: MqttMessage,
  { select, publishResult, logger }: AdapterCommandOptions
): Promise<void> {
  // The broker sends a retained message again at every start of the bridge and after every
  // reconnect. It would undo a later selection.
  if (message.retain) {
    logger.warn(`Ignored a retained adapter command for device ${deviceId}`)
    return
  }

  let command: AdapterCommand | undefined
  try {
    command = parseAdapterCommand(message.payload)
    await select(deviceId, 'reset' in command ? null : command)
    publishResult({ ok: true, command })
  } catch (error) {
    const reason = (error as Error).message
    logger.warn(`Adapter command for device ${deviceId} failed: ${reason}`)
    publishResult({ ok: false, error: reason, command })
  }
}
