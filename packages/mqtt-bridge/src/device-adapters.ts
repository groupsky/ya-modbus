import type { PortResolution, SerialPortInfo } from '@ya-modbus/transport'

import type { Logger } from './types.js'

interface DeviceAdaptersOptions {
  /** The last search for the adapter of a device, undefined for a device without a USB port */
  getAdapter: (deviceId: string) => PortResolution | undefined
  /** Publish the fields on the adapter topic of the device */
  publish: (deviceId: string, fields: Record<string, unknown>) => void
  /** Called on each update with the last search, also when it did not change */
  onUpdate: (deviceId: string, resolution: PortResolution) => void
  logger: Logger
}

const describe = ({ path, locations }: SerialPortInfo): string =>
  locations[0] === undefined ? path : `${path} (${locations[0]})`

/** Publishes which USB adapter each device uses, or the candidates, when this changes */
export function createDeviceAdapters({
  getAdapter,
  publish,
  onUpdate,
  logger,
}: DeviceAdaptersOptions): {
  /** Publish the adapter of a device if it changed since the last call, or always with `force` */
  update: (deviceId: string, force?: boolean) => void
  /** Forget what was published for a device, or for all devices */
  forget: (deviceId?: string) => void
} {
  const published = new Map<string, string>()

  return {
    update(deviceId, force = false) {
      const resolution = getAdapter(deviceId)
      if (!resolution) return
      const key = JSON.stringify(resolution)
      const changed = published.get(deviceId) !== key
      if (changed || force) {
        published.set(deviceId, key)
        if (changed && resolution.state === 'resolved') {
          logger.info(`Device ${deviceId} found its adapter: ${describe(resolution.adapter)}`)
        }
        publish(deviceId, { ...resolution })
      }
      onUpdate(deviceId, resolution)
    },
    forget(deviceId) {
      if (deviceId === undefined) published.clear()
      else published.delete(deviceId)
    },
  }
}
