/**
 * Pauses between requests on one connection
 */

import { Mutex } from 'async-mutex'

import { normalizeModbusError } from './normalize-error.js'
import { sleep } from './retry.js'

/** Requests to one slave: they run in order, and wait while a late reply can still come */
interface SlaveQueue {
  mutex: Mutex
  quietUntil: number
}

/**
 * The last request on a connection: the slave it went to and when it ended.
 *
 * The SlaveTransports on one connection share one LastRequest, so a transport knows when the
 * previous request went to another slave. Some meters do not answer a request that comes too
 * soon after another meter's reply.
 *
 * With an `rtuTimeout`, it also keeps late RTU replies out of later requests (see run).
 */
export class LastRequest {
  private slaveId: number | undefined
  private endedAt = 0
  private readonly queues = new Map<number, SlaveQueue>()

  /**
   * @param rtuTimeout - Response timeout of a serial connection in milliseconds (default: 0,
   *   for TCP: no wait after a timeout)
   * @param onWait - Called after each wait for late replies, with the length of the wait in
   *   milliseconds
   */
  constructor(
    private readonly rtuTimeout = 0,
    private readonly onWait?: (ms: number) => void
  ) {}

  /**
   * Run a request, with its retries, when no late reply of the slave can complete it
   *
   * An RTU reply does not say which request it answers. After a timeout, the late reply can
   * complete the retry, and the reply to the retry is then still on its way, also when the
   * request succeeded. So the next request to this slave waits until the timeout has passed
   * once more. The wait is before `request` runs, so `request` can take the lock of the bus
   * without blocking the other slaves during the wait.
   *
   * @param slaveId - Slave of the request
   * @param send - Sends the request once
   * @param request - Runs the request with the `send` that it gets
   * @returns Result of `request`
   */
  async run<T>(
    slaveId: number,
    send: () => Promise<T>,
    request: (send: () => Promise<T>) => Promise<T>
  ): Promise<T> {
    if (this.rtuTimeout === 0) return request(send)

    let queue = this.queues.get(slaveId)
    if (queue === undefined) {
      queue = { mutex: new Mutex(), quietUntil: 0 }
      this.queues.set(slaveId, queue)
    }
    const slave = queue

    return slave.mutex.runExclusive(async () => {
      const start = performance.now()
      const wait = slave.quietUntil - start
      if (wait > 0) {
        await sleep(Math.ceil(wait))
        this.onWait?.(performance.now() - start)
      }

      let timedOut = false
      try {
        return await request(async () => {
          try {
            return await send()
          } catch (error) {
            if (normalizeModbusError(error).errno === 'ETIMEDOUT') timedOut = true
            throw error
          }
        })
      } finally {
        if (timedOut) slave.quietUntil = performance.now() + this.rtuTimeout
      }
    })
  }

  /**
   * Wait until `delay` ms have passed since the end of the last request, when it went to
   * another slave. No wait before the first request, or before a request to the same slave.
   *
   * @param slaveId - Slave of the next request
   * @param delay - Pause in milliseconds after a request to another slave
   */
  async waitBefore(slaveId: number, delay: number): Promise<void> {
    if (this.slaveId === undefined || this.slaveId === slaveId) return

    const wait = this.endedAt + delay - performance.now()
    if (wait > 0) await sleep(wait)
  }

  /**
   * Note the end of a request, also of a failed one
   *
   * @param slaveId - Slave of the request
   */
  ended(slaveId: number): void {
    this.slaveId = slaveId
    this.endedAt = performance.now()
  }
}
