import type { DataPoint, DeviceDriver } from '@ya-modbus/driver-types'

/** The data points that a poll reads. Write-only and on-demand points are never polled. */
export function polledPoints(driver: DeviceDriver): {
  /** Read on every poll: pollType 'dynamic' (the default) */
  dynamicPoints: DataPoint[]
  /** Read until one read works, and again after a write to one of them */
  staticPoints: DataPoint[]
} {
  const polled = driver.dataPoints.filter((dp) => dp.access !== 'w' && dp.pollType !== 'on-demand')
  return {
    dynamicPoints: polled.filter((dp) => dp.pollType !== 'static'),
    staticPoints: polled.filter((dp) => dp.pollType === 'static'),
  }
}
