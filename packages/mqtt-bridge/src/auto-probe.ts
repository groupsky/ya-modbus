import type { PortResolution, SerialPortInfo } from '@ya-modbus/transport'

import type { AdapterProbeResult, DeviceConfig, Logger } from './types.js'
import { usbPortOf } from './usb-ports.js'

/** Name of an adapter that stays the same when it is plugged in again */
const nameOf = ({ path, serialNumber, locations }: SerialPortInfo): string =>
  locations.length > 0 ? JSON.stringify([...locations].sort()) : (serialNumber ?? path)

const wantsProbe = ({ connection }: DeviceConfig): boolean => {
  const port = usbPortOf(connection)
  return port?.probe === true
}

interface AutoProbeOptions<Device extends { config: DeviceConfig }> {
  /** A device that is added now. The same device ID gives another object after it is added again. */
  getDevice: (deviceId: string) => Device | undefined
  /** True while the adapter of the device changes, or while a probe of it waits or runs */
  isChanging: (deviceId: string) => boolean
  probe: (deviceId: string) => Promise<AdapterProbeResult>
  /** Called with the result of each probe, or its error */
  onResult: (deviceId: string, result: AdapterProbeResult | Error) => void
  logger: Logger
}

/**
 * Looks for the adapter of a device with `port.probe: true` when several adapters match it
 *
 * The same adapters are not tried again: only a match with an adapter that was not there before
 * starts another probe. After several good answers there is no other probe, also when one of these
 * adapters is unplugged: the one that is left can be the wrong one.
 *
 * @returns Function to call with the result of each search for the adapter of a device. Never throws.
 */
export function createAutoProbe<Device extends { config: DeviceConfig }>({
  getDevice,
  isChanging,
  probe,
  onResult,
  logger,
}: AutoProbeOptions<Device>): (deviceId: string, resolution: PortResolution) => void {
  const states = new WeakMap<Device, { tried: Set<string>; stopped: boolean }>()
  const stateOf = (device: Device): { tried: Set<string>; stopped: boolean } => {
    const state = states.get(device) ?? { tried: new Set(), stopped: false }
    states.set(device, state)
    return state
  }

  const run = async (deviceId: string, device: Device): Promise<void> => {
    let result: AdapterProbeResult | Error
    try {
      result = await probe(deviceId)
      const state = stateOf(device)
      // The list can have changed since the search
      for (const { adapter } of result.probed) state.tried.add(nameOf(adapter))
      state.stopped = result.probed.filter(({ ok }) => ok).length > 1
    } catch (error) {
      result = error as Error
    }
    // Not for a device that was removed during the probe
    if (getDevice(deviceId) === device) onResult(deviceId, result)
  }

  return (deviceId, resolution) => {
    // With one adapter left of several, the right one can be missing
    if (resolution.state !== 'ambiguous' || resolution.candidates.length < 2) return
    const device = getDevice(deviceId)
    if (!device || !wantsProbe(device.config) || isChanging(deviceId)) return

    const state = stateOf(device)
    const names = resolution.candidates.map(nameOf)
    if (state.stopped || names.every((name) => state.tried.has(name))) return
    // Before the probe, so that a probe that fails is not repeated either
    for (const name of names) state.tried.add(name)

    logger.info(
      `Several adapters match device ${deviceId}, the bridge looks for the one that answers`
    )
    void run(deviceId, device)
  }
}
