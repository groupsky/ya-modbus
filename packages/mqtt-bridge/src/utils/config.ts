import { readFile } from 'node:fs/promises'

import { z } from 'zod'

import type { MqttBridgeConfig } from '../types.js'

import { mqttBridgeConfigSchema, mqttConfigSchema, mqttUrlSchema } from './config-schema.js'
import { ConfigValidationError } from './config-validator.js'

const DEFAULT_MQTT_URL = 'mqtt://localhost:1883'

// A config file can leave out the MQTT section or its URL. Options from the command line are
// merged in afterwards, so only the file gets these defaults.
const configFileSchema = mqttBridgeConfigSchema.extend({
  mqtt: mqttConfigSchema
    .extend({ url: mqttUrlSchema.default(DEFAULT_MQTT_URL) })
    .default({ url: DEFAULT_MQTT_URL }),
  // Older versions ignored any value. A bridge with such a file must still start.
  stateDir: z.unknown().optional(),
})

export async function loadConfig(configPath: string): Promise<MqttBridgeConfig> {
  const content = await readFile(configPath, 'utf-8')
  let json: unknown
  try {
    json = JSON.parse(content)
  } catch (error) {
    throw new Error(`config file ${configPath} is not valid JSON: ${(error as Error).message}`, {
      cause: error,
    })
  }

  /* istanbul ignore next - defensive: JSON.parse never returns null */
  const result = configFileSchema.safeParse(json === null ? {} : json)

  if (!result.success) throw new ConfigValidationError(result.error)

  const { stateDir } = result.data
  const hasStateDir = typeof stateDir === 'string' && stateDir !== ''
  if (stateDir !== undefined && !hasStateDir) {
    // No chalk here: it is ESM-only, and the library exports this function
    console.warn(`The bridge ignores stateDir in ${configPath}: it is not a path`)
  }

  // Convert Zod output (with T | undefined) to MqttBridgeConfig (with T?)
  const config: MqttBridgeConfig = {
    mqtt: {
      url: result.data.mqtt.url,
      ...(result.data.mqtt.clientId !== undefined && { clientId: result.data.mqtt.clientId }),
      ...(result.data.mqtt.username !== undefined && { username: result.data.mqtt.username }),
      ...(result.data.mqtt.password !== undefined && { password: result.data.mqtt.password }),
      ...(result.data.mqtt.reconnectPeriod !== undefined && {
        reconnectPeriod: result.data.mqtt.reconnectPeriod,
      }),
    },
    ...(result.data.topicPrefix !== undefined && { topicPrefix: result.data.topicPrefix }),
    ...(result.data.statsInterval !== undefined && { statsInterval: result.data.statsInterval }),
    ...(result.data.statsLog !== undefined && { statsLog: result.data.statsLog }),
    ...(hasStateDir && { stateDir }),
    ...(result.data.devices !== undefined && { devices: result.data.devices }),
  }

  return config
}
