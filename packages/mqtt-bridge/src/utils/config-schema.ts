import { z } from 'zod'

import { devicesByLine, pollOrderConflict } from '../poll-lines.js'

import { deviceConfigSchema } from './device-validation.js'

export const mqttUrlSchema = z
  .string()
  .url()
  .regex(/^(mqtt|mqtts|ws|wss):\/\//, {
    message: 'URL must start with mqtt://, mqtts://, ws://, or wss://',
  })

// 24 hours. setTimeout runs delays above 2^31-1 ms (24.8 days) after 1 ms, so a longer
// reconnect period would make the MQTT client reconnect in a tight loop.
const MAX_RECONNECT_PERIOD_MS = 86400000

export const mqttConfigSchema = z.strictObject({
  url: mqttUrlSchema,
  clientId: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
  reconnectPeriod: z
    .number()
    .int()
    .nonnegative()
    .max(MAX_RECONNECT_PERIOD_MS, 'Reconnect period must not exceed 24 hours')
    .optional(),
})

export const mqttBridgeConfigSchema = z.strictObject({
  mqtt: mqttConfigSchema,
  // Levels joined with `/`, such as `home/modbus`. The bridge adds `/{deviceId}/data` and others.
  topicPrefix: z
    .string()
    .min(1, 'Topic prefix must not be empty')
    // eslint-disable-next-line no-control-regex
    .regex(/^[^+#$\x00]*$/, {
      message: 'Topic prefix must not contain MQTT special characters (+, #, $) or null character',
    })
    .refine((prefix) => !prefix.startsWith('/') && !prefix.endsWith('/'), {
      message: 'Topic prefix must not start or end with /',
    })
    .refine((prefix) => !prefix.includes('//'), {
      message: 'Topic prefix must not contain // (an empty level)',
    })
    .optional(),
  statsInterval: z.number().int().min(0).max(86400).optional(),
  statsLog: z.boolean().optional(),
  stateDir: z.string().min(1, 'State directory must not be empty').optional(),
  devices: z
    .array(deviceConfigSchema)
    .superRefine((devices, ctx) => {
      for (const [line, onLine] of devicesByLine(devices)) {
        const message = pollOrderConflict(line, onLine)
        if (message) ctx.addIssue({ code: 'custom', message })
      }
    })
    .optional(),
})
