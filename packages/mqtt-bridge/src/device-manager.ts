import type { DriverLoader } from './driver-loader.js'
import type { DeviceConfig, DeviceStatus } from './types.js'
import { validateDeviceConfig } from './utils/device-validation.js'

/** One of the device states, see `DeviceStatus.state` */
type DeviceState = DeviceStatus['state']

/** Fields of a device status that callers can change; `connected` follows `state` */
export type DeviceStatusUpdate = Partial<Omit<DeviceStatus, 'deviceId' | 'connected'>>

// State changes allowed by updateDeviceState (see DeviceStatus['state'])
const ALLOWED_STATE_CHANGES: Record<DeviceState, readonly DeviceState[]> = {
  disconnected: ['connecting'],
  connecting: ['connected'],
  connected: ['error'],
  error: ['connected'],
}

export class DeviceManager {
  private devices = new Map<string, DeviceStatus>()
  private configs = new Map<string, DeviceConfig>()

  constructor(private driverLoader: DriverLoader) {}

  /** @param connection - Used instead of the connection of the config, for a selected adapter */
  async addDevice(config: DeviceConfig, connection = config.connection): Promise<void> {
    validateDeviceConfig(config)

    if (this.devices.has(config.deviceId)) {
      throw new Error(`Device ${config.deviceId} already exists`)
    }

    const enabled = config.enabled ?? true

    const status: DeviceStatus = {
      deviceId: config.deviceId,
      state: 'disconnected',
      enabled,
      connected: false,
    }

    this.devices.set(config.deviceId, status)
    this.configs.set(config.deviceId, config)

    // Load driver if enabled
    if (enabled) {
      try {
        this.updateDeviceState(config.deviceId, { state: 'connecting' })
        await this.driverLoader.loadDriver(
          config.driver,
          connection,
          config.deviceId,
          config.device
        )
        this.updateDeviceState(config.deviceId, {
          state: 'connected',
          lastUpdate: Date.now(),
        })
      } catch (error) {
        // Clean up device state to allow retry (make operation atomic)
        this.devices.delete(config.deviceId)
        this.configs.delete(config.deviceId)
        throw error
      }
    }
  }

  async removeDevice(deviceId: string): Promise<void> {
    if (!this.devices.has(deviceId)) {
      throw new Error(`Device ${deviceId} not found`)
    }

    await this.driverLoader.unloadDriver(deviceId)
    this.devices.delete(deviceId)
    this.configs.delete(deviceId)
  }

  getDevice(deviceId: string): DeviceStatus | undefined {
    return this.devices.get(deviceId)
  }

  listDevices(): DeviceStatus[] {
    return Array.from(this.devices.values())
  }

  getDeviceCount(): number {
    return this.devices.size
  }

  updateDeviceState(deviceId: string, updates: DeviceStatusUpdate): void {
    const device = this.devices.get(deviceId)
    if (!device) {
      throw new Error(`Device ${deviceId} not found`)
    }

    const state = updates.state ?? device.state
    if (state !== device.state && !ALLOWED_STATE_CHANGES[device.state].includes(state)) {
      throw new Error(`Invalid state change for device ${deviceId}: ${device.state} -> ${state}`)
    }

    this.devices.set(deviceId, {
      ...device,
      ...updates,
      connected: state === 'connected',
    })
  }

  async clear(): Promise<void> {
    const deviceIds = Array.from(this.devices.keys())
    const results = await Promise.allSettled(
      deviceIds.map((id) => this.driverLoader.unloadDriver(id))
    )
    // Also when a driver fails to unload: it is not used any more
    this.devices.clear()
    this.configs.clear()
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) throw failed.reason
  }

  getDeviceConfig(deviceId: string): DeviceConfig | undefined {
    return this.configs.get(deviceId)
  }
}
