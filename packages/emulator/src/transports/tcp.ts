/**
 * TCP transport for Modbus emulator
 *
 * This implementation uses modbus-serial ServerTCP for protocol handling.
 */

import { EventEmitter } from 'events'
import type { Server } from 'net'

import { ServerTCP } from 'modbus-serial'

import type { VerboseLogger } from '../verbose-logger.js'

import { BaseTransport, type IdentifyHandler } from './base.js'
import { createServiceVector, type RequestHandler } from './service-vector.js'

export interface TcpTransportConfig {
  host: string
  port: number
  /** Connections above this number are closed. Default: no limit */
  maxConnections?: number
}

const INIT_TIMEOUT_MS = 10000

// modbus-serial reports the errors of its net.Server (for example EADDRINUSE) as 'serverError'
// and the errors of a client socket as 'socketError'. In practice it does not emit 'error'.
const ERROR_EVENTS = ['serverError', 'socketError']

// Calls EventEmitter's method, so it also works on a server object that has no removeAllListeners()
function removeListeners(server: ServerTCP, ...events: string[]): void {
  for (const event of events) {
    EventEmitter.prototype.removeAllListeners.call(server, event)
  }
}

// modbus-serial keeps its net.Server in `_server` and does not type it. A mocked server has none.
function netServer(server: ServerTCP): Server | undefined {
  return (server as unknown as { _server?: Server })._server
}

// The port net.Server listens on. Falls back to the configured port when the address is not
// known (a mocked server).
function boundPort(server: ServerTCP, configured: number): number {
  const address = netServer(server)?.address()
  return typeof address === 'object' && address !== null ? address.port : configured
}

/**
 * Close a server whose start() was cancelled by stop().
 *
 * ServerTCP starts to listen when it is created, and net.Server.close() has no effect before
 * the port is bound. So the server is closed once it reports 'initialized', and the returned
 * promise resolves when the port is released (issue #545). It also resolves when the server
 * reports that it failed to start, and after the initialization timeout, so that a server
 * which never answers cannot block stop() for longer. A server that binds after the timeout
 * is still closed.
 *
 * The failure listener stays on the abandoned server. It is released together with the server.
 */
function closeWhenInitialized(server: ServerTCP): Promise<void> {
  const emitter = server as unknown as EventEmitter

  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(resolve, INIT_TIMEOUT_MS)

    const onInitialized = (): void => {
      clearTimeout(timeout)
      server.close((err) => (err ? reject(err) : resolve()))
    }
    const onFailed = (): void => {
      clearTimeout(timeout)
      emitter.removeListener('initialized', onInitialized)
      resolve()
    }

    emitter.once('initialized', onInitialized)
    emitter.on('serverError', onFailed)
  })
}

/**
 * Every start() creates a new ServerTCP and never reuses an earlier one, so listeners added
 * to it cannot pile up across start/stop cycles. stop() forgets the server once it is closed.
 * stop() during start() waits until the port is released (see closeWhenInitialized).
 *
 * start() and stop() remove the 'initialized' listener they added. The 'serverError' and
 * 'socketError' listeners stay on a running server until it is closed, and the server keeps
 * serving after an error. A later 'serverError' is always printed. A 'socketError' is a client
 * connection that failed, and is logged only with the verbose logger. The listeners that
 * modbus-serial registers on its own net.Server and sockets are not reachable from here, and
 * its close() removes only the 'data' listener. They are released together with the server once
 * nothing references it. Reusing a server instance would also require removing them (see #253).
 */
export class TcpTransport extends BaseTransport {
  private config: TcpTransportConfig
  private requestHandler?: RequestHandler
  private identifyHandler?: IdentifyHandler
  private server?: ServerTCP
  private started = false
  private initReject?: (reason: Error) => void
  private initTimeout?: NodeJS.Timeout
  private port?: number
  private stopping?: Promise<void>

  constructor(
    config: TcpTransportConfig,
    private logger?: VerboseLogger
  ) {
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

    const { host } = this.config
    const serviceVector = createServiceVector(() => this.requestHandler, {
      getIdentifyHandler: () => this.identifyHandler,
    })

    // ServerTCP uses `options.port || 502`, so port 0 would become 502. The string '0' passes that
    // check, and net.Server.listen() takes it as port 0: the system picks a free port.
    const options = {
      host,
      port: (this.config.port === 0 ? '0' : this.config.port) as number,
      unitID: 255, // Listen to all unit IDs
    }

    // Create server
    const server = new ServerTCP(serviceVector, options)
    const emitter = server as unknown as EventEmitter
    this.server = server

    // net.Server closes the connections above the limit by itself
    const { maxConnections } = this.config
    const listener = netServer(server)
    if (listener && maxConnections !== undefined) {
      listener.maxConnections = maxConnections
    }

    // Wait for initialized event with timeout
    return new Promise<void>((resolve, reject) => {
      let isInitializing = true
      this.initReject = reject

      this.initTimeout = setTimeout(() => {
        isInitializing = false
        delete this.initReject
        delete this.initTimeout
        removeListeners(server, 'initialized', ...ERROR_EVENTS)
        delete this.server
        reject(
          new Error(`TCP server initialization timeout after 10s (${host}:${this.config.port})`)
        )
      }, INIT_TIMEOUT_MS)

      server.on('initialized', () => {
        isInitializing = false
        delete this.initReject
        clearTimeout(this.initTimeout)
        delete this.initTimeout
        // Keep the error listeners: they log the errors of the running server. stop() removes
        // them.
        removeListeners(server, 'initialized')
        this.port = boundPort(server, this.config.port)
        this.started = true
        resolve()
      })

      // A failed listen() is reported as 'serverError'. After start, the error is printed and
      // the server keeps serving.
      emitter.on('serverError', (err: Error) => {
        if (isInitializing) {
          isInitializing = false
          delete this.initReject
          clearTimeout(this.initTimeout)
          delete this.initTimeout
          removeListeners(server, 'initialized', ...ERROR_EVENTS)
          delete this.server
          reject(err)
        } else {
          console.error(`TCP transport error on ${host}:${this.port}:`, err)
        }
      })
      emitter.on('socketError', (err: Error) => this.logger?.logError('TCP socket', err))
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

  private async closeServer(server: ServerTCP): Promise<void> {
    if (this.started) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()))
      })
      // A running server keeps its error listeners until it is closed
      removeListeners(server, ...ERROR_EVENTS)
    } else {
      this.cancelStart(server)
      // The server of a start() that is still pending is binding the port (issue #545)
      try {
        await closeWhenInitialized(server)
      } catch (err) {
        // The server listens and could not be closed
        this.started = true
        this.port = boundPort(server, this.config.port)
        throw err
      }
    }

    this.started = false
    delete this.server
    delete this.port
  }

  private cancelStart(server: ServerTCP): void {
    clearTimeout(this.initTimeout)
    delete this.initTimeout

    // Clean up event listeners FIRST to prevent race condition (issue #294)
    // This ensures 'initialized' can't fire after we reject the Promise
    removeListeners(server, 'initialized', ...ERROR_EVENTS)

    this.initReject?.(new Error('Transport stopped during initialization'))
    delete this.initReject
  }

  /**
   * The port the server listens on, while it is started. With port 0 in the config, this is the
   * free port that the system picked.
   */
  getPort(): number | undefined {
    return this.port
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
