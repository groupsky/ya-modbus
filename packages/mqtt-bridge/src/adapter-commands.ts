import type { SerialPortInfo } from '@ya-modbus/transport'
import { z } from 'zod'

import { toError } from './to-error.js'
import type { AdapterProbeResult, AdapterSelector, Logger, MqttMessage } from './types.js'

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

function parseJson(payload: Buffer): unknown {
  try {
    return JSON.parse(payload.toString())
  } catch {
    throw new Error('The message is not valid JSON')
  }
}

/** Command to select the adapter of a device: a JSON object with exactly one known key */
function parseAdapterCommand(payload: Buffer): AdapterCommand {
  const result = commandSchema.safeParse(parseJson(payload))
  if (!result.success) {
    throw new Error(
      'The message must be a JSON object with one of "location": "<name>", "path": "<path>" ' +
        'and "reset": true'
    )
  }
  return result.data
}

const probeSchema = z.strictObject({ probe: z.literal(true) })

function parseProbeCommand(payload: Buffer): z.infer<typeof probeSchema> {
  const result = probeSchema.safeParse(parseJson(payload))
  if (!result.success) throw new Error('The message must be the JSON object {"probe": true}')
  return result.data
}

interface CommandOptions {
  publishResult: (result: Record<string, unknown>) => void
  logger: Logger
}

/**
 * Parse and run a command. `run` returns more fields for the result: with an `error`, the command
 * failed.
 */
async function handleCommand<Command>(
  deviceId: string,
  message: MqttMessage,
  { publishResult, logger }: CommandOptions,
  parse: (payload: Buffer) => Command,
  run: (command: Command) => Promise<{ error?: string }>
): Promise<void> {
  // The broker sends a retained message again at every start of the bridge and after every
  // reconnect. It would undo a later selection.
  if (message.retain) {
    logger.warn(`Ignored a retained adapter command for device ${deviceId}`)
    return
  }

  let command: Command | undefined
  let result: { error?: string }
  try {
    command = parse(message.payload)
    result = await run(command)
  } catch (error) {
    result = { error: toError(error).message }
  }
  const { error } = result
  if (error !== undefined) logger.warn(`Adapter command for device ${deviceId} failed: ${error}`)
  publishResult({ ok: error === undefined, ...result, command })
}

/** Handle a message on the topic `{deviceId}/adapter/set`. Never rejects. */
export function handleAdapterCommand(
  deviceId: string,
  message: MqttMessage,
  options: CommandOptions & {
    select: (deviceId: string, adapter: AdapterSelector | null) => Promise<void>
  }
): Promise<void> {
  return handleCommand(deviceId, message, options, parseAdapterCommand, async (command) => {
    await options.select(deviceId, 'reset' in command ? null : command)
    return {}
  })
}

/** Fields of the message about a probe. With an `error`, no adapter was selected. */
export function describeProbe({ selected, probed }: AdapterProbeResult): {
  error?: string
  selected?: SerialPortInfo
  probed: AdapterProbeResult['probed']
} {
  if (selected) return { selected, probed }
  const good = probed.filter(({ ok }) => ok).map(({ adapter }) => adapter.path)
  const error = good.length
    ? `${good.length} adapters gave a good answer: ${good.join(', ')}. Select one of them`
    : 'No adapter gave a good answer'
  return { error, probed }
}

/** Handle a message on the topic `{deviceId}/adapter/probe`. Never rejects. */
export function handleProbeCommand(
  deviceId: string,
  message: MqttMessage,
  options: CommandOptions & { probe: (deviceId: string) => Promise<AdapterProbeResult> }
): Promise<void> {
  return handleCommand(deviceId, message, options, parseProbeCommand, async () =>
    describeProbe(await options.probe(deviceId))
  )
}
