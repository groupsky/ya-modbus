import type { MqttClient } from 'mqtt'

/** Longest wait for a broker that does not answer the disconnect or an open subscribe */
const CLOSE_TIMEOUT_MS = 2000

/**
 * Disconnect the client. A connected client sends what was published before and disconnects
 * cleanly. Any other client is closed at once: a clean end would wait for a broker that is away.
 *
 * Resolves after CLOSE_TIMEOUT_MS at the latest. The connection is then cut, and the broker
 * publishes the last-will, unless it already got the disconnect. Not with a second end(true), which mqtt.js ignores while the first
 * end() waits.
 *
 * The client needs an 'error' listener until it is closed: a connection reset is emitted as an
 * 'error' event, which is an uncaught exception without one. The listeners of mqtt.js must stay
 * too, because they stop its timers.
 */
export function closeMqttClient(client: MqttClient): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      client.stream.destroy()
      resolve()
    }, CLOSE_TIMEOUT_MS)
    client.end(!client.connected, {}, () => {
      clearTimeout(timer)
      resolve()
    })
  })
}
