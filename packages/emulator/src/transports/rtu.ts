/**
 * RTU (serial) transport for Modbus emulator
 *
 * This implementation uses modbus-serial ServerSerial for protocol handling.
 */

import { EventEmitter } from 'events'

import { ServerSerial } from 'modbus-serial'

import { BaseTransport, type IdentifyHandler } from './base.js'
import { createServiceVector, type RequestHandler } from './service-vector.js'

export interface RtuTransportConfig {
  port: string
  baudRate?: number
  parity?: 'none' | 'even' | 'odd'
  dataBits?: 7 | 8
  stopBits?: 1 | 2
  lock?: boolean
}

const OPEN_TIMEOUT_MS = 10000

/**
 * Close a server. A port that is closed already counts as closed: serialport closes the port by
 * itself when the adapter is unplugged, and it also gives the port up when closing it fails.
 * ServerSerial.close() would fail with 'Port is not open' then, on every call.
 */
function closePort(server: ServerSerial): Promise<void> {
  const { getPort } = server as unknown as { getPort?: () => { isOpen: boolean } }
  if (getPort?.call(server).isOpen === false) {
    return Promise.resolve()
  }
  return new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()))
  })
}

/**
 * Close a server whose start() was cancelled by stop().
 *
 * A serial port that is still opening cannot be closed. So the server is closed once its port
 * is open, and the returned promise resolves when the port is released (issue #297). It also
 * resolves when the port fails to open, and after a timeout, so that a port which never answers
 * cannot block stop() for longer. A port that opens after the timeout is still closed.
 */
function closeWhenOpened(server: ServerSerial, opened: Promise<boolean>): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let timedOut = false
    const timeout = setTimeout(() => {
      timedOut = true
      resolve()
    }, OPEN_TIMEOUT_MS)

    opened
      .then((isOpen) => {
        clearTimeout(timeout)
        return isOpen ? closePort(server) : undefined
      })
      .catch((err: unknown) => {
        if (timedOut) {
          // stop() has resolved already, so nothing else reports that the port stays open
          console.error('RTU transport error:', err)
        }
        throw err
      })
      .then(resolve, reject)
  })
}

/**
 * Every start() creates a new ServerSerial and never reuses an earlier one, so listeners added
 * to it cannot pile up across start/stop cycles. stop() forgets the server once it is closed.
 * stop() during start() waits until the port is released (see closeWhenOpened).
 *
 * stop() and a failed start() remove the 'error' listener that start() added. The listeners that
 * modbus-serial registers on the serial port and its parser stream are not reachable from here,
 * and its close() removes only the 'data' listener. They are released together with the server
 * once nothing references it. Reusing a server instance would also require removing them
 * (see #253).
 */
export class RtuTransport extends BaseTransport {
  private config: RtuTransportConfig
  private requestHandler?: RequestHandler
  private identifyHandler?: IdentifyHandler
  private server?: ServerSerial
  private started = false
  private initReject?: (reason: Error) => void
  // Tells whether the port of the last start() opened. Pending while the port is opening.
  private opened: Promise<boolean> = Promise.resolve(false)
  private stopping?: Promise<void>

  constructor(config: RtuTransportConfig) {
    super()
    this.config = config
  }

  async start(): Promise<void> {
    if (this.stopping) {
      throw new Error('Transport is stopping')
    }

    if (this.started) {
      throw new Error('Transport already started')
    }

    // A second start() would replace the server the first one is still waiting for
    if (this.initReject) {
      throw new Error('Transport already starting')
    }

    // A slave on a serial line ignores a request for an address that is not its own
    const serviceVector = createServiceVector(() => this.requestHandler, {
      unknownSlave: 'silence',
      getIdentifyHandler: () => this.identifyHandler,
    })

    // Build options with only defined serial port parameters
    // Filter out undefined values to satisfy exactOptionalPropertyTypes
    const options = Object.fromEntries(
      Object.entries({
        path: this.config.port,
        unitID: 255, // Listen to all unit IDs
        baudRate: this.config.baudRate,
        parity: this.config.parity,
      }).filter(([, value]) => value !== undefined)
    ) as unknown as ConstructorParameters<typeof ServerSerial>[1]

    let reportOpened!: (isOpen: boolean) => void
    this.opened = new Promise<boolean>((resolve) => (reportOpened = resolve))

    // Create and start server
    return new Promise<void>((resolve, reject) => {
      const server = new ServerSerial(
        serviceVector,
        {
          ...options,
          openCallback: (err: Error | null) => {
            reportOpened(!err)
            // stop() cancelled this start() while the port was opening, and closes the port
            // (issue #297)
            if (this.initReject !== reject) {
              return
            }

            delete this.initReject
            if (err) {
              // Clean up error listener to prevent memory leak (issue #280)
              EventEmitter.prototype.removeAllListeners.call(server, 'error')
              delete this.server
              reject(err)
            } else {
              this.started = true
              resolve()
            }
          },
        },
        // @ts-expect-error - ServerSerial accepts third parameter serialportOptions but typedef is incomplete
        {
          // ServerSerial ignores the data bits and stop bits in its own options (issue #957).
          // The fallback also covers null, which a config file can hold.
          dataBits: this.config.dataBits ?? 8,
          stopBits: this.config.stopBits ?? 1,
          lock: this.config.lock ?? true,
        }
      )

      this.server = server
      this.initReject = reject

      // Handle errors
      server.on('error', (err) => {
        // Log error but don't stop server
        console.error('RTU transport error:', err)
      })
    })
  }

  /**
   * Closes the server. A call while an earlier one is still pending returns the promise of that
   * call. When closing fails, the transport stays started, so a later stop() tries again.
   */
  stop(): Promise<void> {
    if (!this.server) {
      return Promise.resolve()
    }
    this.stopping ??= this.closeServer(this.server).finally(() => {
      delete this.stopping
    })
    return this.stopping
  }

  private async closeServer(server: ServerSerial): Promise<void> {
    if (this.started) {
      await closePort(server)
    } else {
      // If initialization is pending, reject it (issue #297)
      this.initReject?.(new Error('Transport stopped during initialization'))
      delete this.initReject
      try {
        await closeWhenOpened(server, this.opened)
      } catch (err) {
        // The port is open and could not be closed
        this.started = true
        throw err
      }
    }

    // Clean up event listeners to prevent memory leaks (issue #253)
    // Use EventEmitter.prototype since modbus-serial doesn't expose these methods in types
    EventEmitter.prototype.removeAllListeners.call(server, 'error')
    this.started = false
    delete this.server
  }

  send(_slaveId: number, _response: Buffer): Promise<void> {
    if (!this.started) {
      return Promise.reject(new Error('Transport not started'))
    }
    // Responses are sent automatically by modbus-serial server
    // This method is kept for interface compatibility
    return Promise.resolve()
  }

  onRequest(handler: RequestHandler): void {
    this.requestHandler = handler
  }

  override onIdentify(handler: IdentifyHandler): void {
    this.identifyHandler = handler
  }
}
