import type { DataPoint } from '@ya-modbus/driver-types'

export function getEnumLabel(dataPoint: DataPoint, value: unknown): string | undefined {
  const { type, enumValues } = dataPoint
  if (type !== 'enum' || !enumValues || (typeof value !== 'number' && typeof value !== 'string')) {
    return undefined
  }

  return Object.hasOwn(enumValues, value) ? enumValues[value] : undefined
}
