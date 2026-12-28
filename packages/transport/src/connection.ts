/**
 * Detection of lost connections and reopening of modbus-serial clients
 */

import { EventEmitter } from 'node:events'
import { Socket } from 'node:net'

import type ModbusRTU from 'modbus-serial'

import { CONNECTION_CLOSED, normalizeModbusError, type ModbusError } from './normalize-error.js'

/** Delay before the first attempt to reopen a lost connection, in milliseconds */
export const REOPEN_DELAY_MS = 1000

/** Longest delay between attempts to reopen a lost connection, in milliseconds */
export const MAX_REOPEN_DELAY_MS = 60_000

/** Request timeouts in a row after which a TCP connection is replaced */
const MAX_TCP_TIMEOUTS = 10

/** Message of the error that serialport gives when it closes a port that is not open */
const PORT_CLOSED_MESSAGE = 'Port is not open'

/**
 * Opens a new connected and configured client
 */
export type OpenClient = () => Promise<ModbusRTU>

/**
 * Check if an error means that the connection is lost (see ModbusConnection)
 *
 * @param error - Value that was thrown or used to reject a promise
 * @returns True for a ConnectionLostError
 */
export function isConnectionLostError(error: unknown): error is ModbusError {
  return error instanceof Error && error.name === 'ConnectionLostError'
}

/**
 * Close a client so that a late 'error' event cannot crash the process
 *
 * modbus-serial stops forwarding the 'error' events of its port when the client
 * closes. An error that the port emits after that (for example from an unplugged
 * adapter) would have no listener, so the port keeps one that ignores it.
 *
 * @param onCloseError - Called with the error of a port that did not close. It must not throw.
 * @returns Resolves when the port is closed, also when it was closed already (for example because
 *   its adapter was unplugged), and when it did not close. Rejects only when the call throws.
 */
export async function closeClient(
  client: ModbusRTU,
  onCloseError?: (error: unknown) => void
): Promise<void> {
  const port: unknown = Reflect.get(client, '_port')
  if (port instanceof EventEmitter) port.on('error', () => undefined)
  await new Promise<void>((resolve) => {
    client.close((error?: Error | null) => {
      if (error && error.message !== PORT_CLOSED_MESSAGE) onCloseError?.(error)
      resolve()
    })
    // TCP close only sends FIN. A silent peer can keep the socket open indefinitely.
    tcpSocket(port)?.destroy()
  })
}

function tcpSocket(port: unknown): Socket | undefined {
  const socket: unknown = port instanceof EventEmitter ? Reflect.get(port, '_client') : undefined
  return socket instanceof Socket ? socket : undefined
}

/**
 * Drop the bytes that a serial port got before this request
 *
 * modbus-serial keeps a late reply of one slave in the buffer of its serial port while another
 * slave is read. The next request to the first slave would then get that old reply. TCP ports
 * have no such buffer.
 */
function dropOldBytes(client: ModbusRTU): void {
  const port: unknown = Reflect.get(client, '_port')
  if (port instanceof EventEmitter && Buffer.isBuffer(Reflect.get(port, '_buffer'))) {
    Reflect.set(port, '_buffer', Buffer.alloc(0))
  }
}

/**
 * Error for a request on a connection that was closed with close()
 *
 * @param target - Port path or host:port
 */
function connectionClosedError(target: string | undefined): ModbusError {
  const error: ModbusError = new Error(
    `Connection ${target === undefined ? '' : `to ${target} `}was closed`
  )
  error.name = CONNECTION_CLOSED
  return error
}

/** Marks ModbusConnection objects, the same for all copies of this package */
const CONNECTION = Symbol.for('@ya-modbus/transport/ModbusConnection')

/**
 * Error for a lost connection, or for a port that was never open, with code and errno of a
 * Node.js system error cause
 */
function connectionLostError(
  target: string | undefined,
  cause: unknown,
  wasOpen = true
): ModbusError {
  const reason = normalizeModbusError(cause)
  // A port that was never open was not lost
  const message = wasOpen
    ? `Connection ${target === undefined ? '' : `to ${target} `}lost: ${reason.message}`
    : `Could not open ${target ?? 'the connection'}: ${reason.message}`
  const error: ModbusError = new Error(message, { cause: reason })
  error.name = 'ConnectionLostError'
  // modbus-serial gives all its port errors errno 'ECONNREFUSED', also an unplugged
  // serial adapter. Only Node.js system errors (they have a code) give a real errno.
  if (reason.code !== undefined) {
    error.code = reason.code
    error.errno = reason.errno
  }
  return error
}

/**
 * A connection that works has a client. A lost connection has the error that requests
 * reject with, and the client that was lost (none when the connection started lost).
 */
type ConnectionState =
  | { client: ModbusRTU; lostError?: undefined }
  | { client: ModbusRTU | undefined; lostError: ModbusError }

/**
 * A modbus-serial client together with the state of its connection.
 *
 * modbus-serial emits 'error' (for example when a USB serial adapter is unplugged)
 * and 'close' when the port fails. Node.js throws an 'error' event that has no
 * listener, which crashes the process. ModbusConnection listens for both events
 * and for clients that are no longer open, and then marks the connection as lost:
 * - requests in flight reject at once, without waiting for the response timeout
 * - later requests reject with the same ConnectionLostError without using the port
 * - with an `open` function, the first request after a delay opens a new client.
 *   The delay starts at REOPEN_DELAY_MS and doubles after each attempt that does
 *   not lead to a successful request, up to MAX_REOPEN_DELAY_MS.
 * - without an `open` function, requests reject until the owner of the client
 *   opens it again
 *
 * A TCP connection with an `open` function is also lost after MAX_TCP_TIMEOUTS request
 * timeouts in a row. The next request then opens a new client without a delay.
 *
 * After close(), requests in flight and later requests reject at once with a
 * ConnectionClosedError. They are not retried. A connection that was already lost keeps its
 * ConnectionLostError.
 *
 * A connection created with the error of a failed open (for example a USB serial
 * adapter that is not plugged in) starts lost in the same way.
 */
export class ModbusConnection {
  readonly [CONNECTION] = true
  private state: ConnectionState
  private timeouts = 0
  private reopenDelay = REOPEN_DELAY_MS
  private reopenAt = 0
  private reopening: Promise<ModbusRTU> | undefined
  private closed = false
  private closing: Promise<void> | undefined
  // Resolves when the port of the last lost client is closed
  private lostClientClosed: Promise<void> = Promise.resolve()
  private readonly inFlight = new Set<(error: ModbusError) => void>()

  /**
   * @param client - Connected modbus-serial client
   * @param target - Port path or host:port, used in error messages
   * @param open - Opens a new client after the connection is lost
   * @param onCloseError - Called with the error of a port that did not close. It must not throw.
   */
  constructor(
    client: ModbusRTU,
    target?: string,
    open?: OpenClient,
    onCloseError?: (error: unknown) => void
  )
  /**
   * @param openError - Error of a failed attempt to open the port. The connection starts
   *   lost: requests reject with a ConnectionLostError, and the first request after
   *   REOPEN_DELAY_MS calls `open`.
   * @param target - Port path or host:port, used in error messages
   * @param open - Opens a new client
   * @param onCloseError - Called with the error of a port that did not close. It must not throw.
   */
  constructor(
    openError: Error,
    target: string | undefined,
    open: OpenClient,
    onCloseError?: (error: unknown) => void
  )
  constructor(
    client: ModbusRTU | Error,
    private readonly target?: string,
    private readonly open?: OpenClient,
    private readonly onCloseError?: (error: unknown) => void
  ) {
    if (client instanceof Error) {
      this.state = { client: undefined, lostError: connectionLostError(target, client, false) }
      this.delayReopen()
    } else {
      this.state = { client }
      this.watch(client)
    }
  }

  /**
   * The error that requests reject with while the connection is lost, or undefined while it
   * works. The request that opens the port again clears it.
   */
  get error(): ModbusError | undefined {
    return this.state.lostError
  }

  /**
   * Run a request with the client
   *
   * @param request - Request to run
   * @returns Result of the request
   * @throws ConnectionLostError when the connection is lost before or during the request
   * @throws ConnectionClosedError when the connection is closed before or during the request
   */
  async run<T>(request: (client: ModbusRTU) => Promise<T>): Promise<T> {
    const { state } = this
    // No await while the connection works, so the request starts at once
    const client = state.lostError === undefined ? state.client : await this.reopen(state.lostError)
    // A TCP client is still open for a moment while it closes. After that, the owner of the client
    // can open it again.
    if (this.closing !== undefined || (this.closed && !client.isOpen)) {
      throw connectionClosedError(this.target)
    }

    // Assigned at once: the promise executor runs synchronously
    let rejectInFlight!: (error: ModbusError) => void
    const aborted = new Promise<never>((_resolve, reject) => {
      rejectInFlight = reject
    })
    // Handled here too, in case request() throws before Promise.race() listens
    aborted.catch(() => undefined)
    this.inFlight.add(rejectInFlight)
    try {
      dropOldBytes(client)
      const value = await Promise.race([request(client), aborted])
      // The port works, so the next loss starts again with the shortest delay
      this.timeouts = 0
      this.reopenDelay = REOPEN_DELAY_MS
      return value
    } catch (error) {
      // modbus-serial clears isOpen on some failures without an event (TCP socket errors)
      if (!client.isOpen) {
        this.lose(client, error)
      } else {
        this.countTimeout(client, error)
      }
      throw error
    } finally {
      this.inFlight.delete(rejectInFlight)
    }
  }

  /**
   * Treat a connection that works as lost: its port is closed, requests in flight reject, and a
   * later request opens it again.
   *
   * @param cause - Why the connection must not be used any more
   * @returns Resolves when the port is closed, so that another connection can open it
   */
  drop(cause: Error): Promise<void> {
    if (this.state.client) this.lose(this.state.client, cause)
    return this.lostClientClosed
  }

  /**
   * Close the client and stop reopening it. Requests in flight reject at once. Resolves when
   * the port is closed, also when a request was opening it again, and when the port did not
   * close: `onCloseError` gets the error. Rejects only when the call to close throws and there is
   * no `onCloseError`.
   */
  close(): Promise<void> {
    // The TCP port stores only one close callback. Share it across callers while it runs. The
    // owner of the client can open it again after that, and then it needs a new close.
    return (this.closing ??= this.closeOnce().finally(() => {
      this.closing = undefined
    }))
  }

  private async closeOnce(): Promise<void> {
    this.closed = true
    if (this.inFlight.size > 0) {
      const error = connectionClosedError(this.target)
      for (const reject of this.inFlight) reject(error)
    }
    // A client that opens now is closed at once (see openClient)
    if (this.reopening) await this.reopening.catch(() => undefined)
    const { state } = this
    // A lost client or a client that is not open needs no close. modbus-serial never
    // calls back when it closes a TCP client whose socket is closed.
    if (state.lostError !== undefined || !state.client.isOpen) return

    await this.closePort(state.client)
  }

  /** Close a client. An error goes to onCloseError. Rejects only when that is not set. */
  private async closePort(client: ModbusRTU): Promise<void> {
    try {
      await closeClient(client, this.onCloseError)
    } catch (error) {
      if (!this.onCloseError) throw error
      this.onCloseError(error)
    }
  }

  private watch(client: ModbusRTU): void {
    // The listeners stay for the life of the client: a late 'error' from a lost
    // client must not crash the process
    client.on('error', (error: unknown) => this.lose(client, error))
    client.on('close', () => this.lose(client, 'port closed'))
  }

  /** Replace a TCP connection that stays open but no longer answers */
  private countTimeout(client: ModbusRTU, error: unknown): void {
    if (normalizeModbusError(error).errno !== 'ETIMEDOUT') {
      // Any other failure, for example a Modbus exception, is an answer of the peer
      this.timeouts = 0
      return
    }
    // Without `open`, a closed client would stay closed
    if (this.open === undefined || !tcpSocket(Reflect.get(client, '_port'))) return
    this.timeouts++
    if (this.timeouts < MAX_TCP_TIMEOUTS) return

    // Open again without a delay: dead slaves behind a gateway must not block the working ones.
    // The timeouts already limit how often this happens.
    this.lose(client, error, false)
  }

  private lose(client: ModbusRTU, cause: unknown, delay = true): void {
    // Ignore events from clients that were replaced, and repeated events
    if (client !== this.state.client || this.state.lostError !== undefined || this.closed) return

    this.timeouts = 0
    const lostError = connectionLostError(this.target, cause)
    this.state = { client, lostError }
    if (delay) this.delayReopen()
    else this.reopenAt = 0
    for (const reject of this.inFlight) reject(lostError)
    // serialport closes the port on a disconnect. A port that is still open keeps
    // its lock, and the reopen would fail.
    if (client.isOpen) this.lostClientClosed = this.closePort(client)
  }

  /** Set the time of the next reopen attempt, and wait longer after that one */
  private delayReopen(): void {
    this.reopenAt = performance.now() + this.reopenDelay
    this.reopenDelay = Math.min(this.reopenDelay * 2, MAX_REOPEN_DELAY_MS)
  }

  /**
   * Get a working client for a lost connection, unless it is too early to try again
   *
   * @param lostError - The error that the connection was lost with
   */
  private reopen(lostError: ModbusError): Promise<ModbusRTU> {
    if (this.open === undefined) {
      // The owner of the client can open it again
      const { client } = this.state
      if (client?.isOpen && !this.closed) {
        this.state = { client }
        return Promise.resolve(client)
      }
      return Promise.reject(lostError)
    }
    if (this.closed || performance.now() < this.reopenAt) return Promise.reject(lostError)

    // Requests that come while the client opens wait for the same attempt
    this.reopening ??= this.openClient(this.open, lostError).finally(() => {
      this.reopening = undefined
    })
    return this.reopening
  }

  private async openClient(open: OpenClient, lostError: ModbusError): Promise<ModbusRTU> {
    let client: ModbusRTU
    try {
      client = await open()
    } catch (error) {
      // Without a client, the port has never been open
      const openError = connectionLostError(this.target, error, this.state.client !== undefined)
      this.state = { client: this.state.client, lostError: openError }
      this.delayReopen()
      throw openError
    }
    if (this.closed) {
      // close() was called while the client was opening, and waits until the port is closed
      await this.closePort(client)
      throw lostError
    }

    this.state = { client }
    this.watch(client)
    return client
  }
}

/**
 * Use a ModbusConnection as it is, or wrap a plain client in a new one
 *
 * Checks the mark instead of `instanceof`, because the CommonJS and ES module
 * builds of this package each have their own ModbusConnection class.
 *
 * @param client - A ModbusConnection or a connected modbus-serial client
 * @returns The connection
 */
export function toConnection(client: ModbusRTU | ModbusConnection): ModbusConnection {
  return CONNECTION in client ? client : new ModbusConnection(client)
}
