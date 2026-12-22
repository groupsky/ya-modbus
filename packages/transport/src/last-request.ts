/**
 * Pause between requests to different slaves on one connection
 */

import { normalizeModbusError } from './normalize-error.js'
import { sleep, withRetry, type RetryLogger } from './retry.js'

/**
 * The last request on a connection: the slave it went to and when it ended.
 *
 * The SlaveTransports on one connection share one LastRequest, so a transport knows when the
 * previous request went to another slave. Some meters do not answer a request that comes too
 * soon after another meter's reply.
 */
export class LastRequest {
  private slaveId: number | undefined
  private endedAt = 0

  private readonly quietUntil = new Map<number, number>()

  constructor(private readonly rtuTimeout = 0) {}

  /** RTU replies lack a transaction ID. A late reply can satisfy a retry,
   * leaving the retry's own reply in flight even after success. */
  async run<T>(
    slaveId: number,
    send: () => Promise<T>,
    maxRetries: number,
    logger?: RetryLogger,
    retryDelay?: number
  ): Promise<T> {
    if (!this.rtuTimeout) return withRetry(send, maxRetries, logger, retryDelay)

    const wait = (this.quietUntil.get(slaveId) ?? 0) - performance.now()
    if (wait > 0) await sleep(Math.ceil(wait))
    this.quietUntil.delete(slaveId)

    let timedOut = false
    try {
      return await withRetry(
        async () => {
          try {
            return await send()
          } catch (error) {
            const failure = normalizeModbusError(error)
            if (failure.errno === 'ETIMEDOUT' || failure.code === 'ETIMEDOUT') timedOut = true
            throw failure
          }
        },
        maxRetries,
        logger,
        retryDelay
      )
    } finally {
      if (timedOut) {
        this.quietUntil.set(slaveId, performance.now() + this.rtuTimeout)
      }
    }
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
