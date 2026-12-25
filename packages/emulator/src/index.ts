/**
 * @ya-modbus/emulator - Software Modbus device emulator
 */

export { ModbusEmulator } from './emulator.js'
export { EmulatedDevice } from './device.js'
export type {
  EmulatorConfig,
  DeviceConfig,
  DeviceIdentification,
  RegisterStorage,
} from './types/config.js'
export type { EmulatedDevice as IEmulatedDevice } from './types/device.js'
