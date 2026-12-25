/**
 * Tests for RtuTransport
 */

import { EventEmitter } from 'node:events'

import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals'

import { RtuTransport } from './rtu.js'
import type { RequestHandler } from './service-vector.js'
import { callServiceVector } from './test-helpers.js'

// Store captured service vector for testing
let capturedServiceVector: any = null

let mockServerInstance: any
let eventListeners: Map<string, Set<(...args: unknown[]) => void>>
// Track removeAllListeners calls across all mock instances
let allRemoveAllListenersCalls: Array<{ event: string | undefined }> = []

// Mock modbus-serial
jest.mock('modbus-serial', () => {
  return {
    ServerSerial: jest
      .fn()
      .mockImplementation((vector: any, options: any, _serialportOptions?: any) => {
        // Capture service vector for testing
        capturedServiceVector = vector
        eventListeners = new Map()

        // Call openCallback immediately to simulate successful connection
        if (options.openCallback) {
          setImmediate(() => options.openCallback(null))
        }

        mockServerInstance = {
          close: jest.fn((cb: (err: Error | null) => void) => cb(null)),
          on: jest.fn((event: string, listener: (...args: unknown[]) => void) => {
            // Track listeners
            if (!eventListeners.has(event)) {
              eventListeners.set(event, new Set())
            }
            eventListeners.get(event)!.add(listener)
          }),
          removeAllListeners: jest.fn((event?: string) => {
            allRemoveAllListenersCalls.push({ event })
            if (event) {
              eventListeners.delete(event)
            } else {
              eventListeners.clear()
            }
          }),
          listenerCount: jest.fn((event: string) => {
            return eventListeners.get(event)?.size ?? 0
          }),
          socks: new Map(),
        }

        return mockServerInstance
      }),
  }
})

describe('RtuTransport', () => {
  let transport: RtuTransport

  beforeEach(() => {
    capturedServiceVector = null
    allRemoveAllListenersCalls = []
    jest.clearAllMocks()
  })

  afterEach(async () => {
    await transport?.stop()
  })

  describe('lifecycle', () => {
    it('should create RTU transport with port config', () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      expect(transport).toBeDefined()
    })

    it('should create RTU transport with full config', () => {
      transport = new RtuTransport({
        port: '/dev/ttyUSB0',
        baudRate: 19200,
        parity: 'even',
        dataBits: 8,
        stopBits: 1,
      })
      expect(transport).toBeDefined()
    })

    it('should use default serial parameters if not specified', () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      expect(transport).toBeDefined()
    })

    it('should start transport', async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await expect(transport.start()).resolves.not.toThrow()
    })

    it('should stop transport', async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()
      await expect(transport.stop()).resolves.not.toThrow()
    })

    it('should not fail when stopping already stopped transport', async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await expect(transport.stop()).resolves.not.toThrow()
    })

    it('should throw error when starting already started transport', async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()
      await expect(transport.start()).rejects.toThrow('Transport already started')
    })

    it('should not accumulate event listeners after repeated start/stop cycles', async () => {
      // This test verifies the fix for issue #253: Event listener memory leak
      // RTU transport has the same issue as TCP - 'error' listener is never removed

      // Track listener counts across multiple transports
      const listenerCounts: number[] = []

      // Run 5 start/stop cycles
      for (let i = 0; i < 5; i++) {
        transport = new RtuTransport({ port: '/dev/ttyUSB0' })
        await transport.start()

        // Record listener count after start (only 'error' listener in RTU)
        const count = mockServerInstance.listenerCount('error')
        listenerCounts.push(count)

        await transport.stop()
      }

      // After the fix: all cycles should have the same listener count (1 listener per cycle)
      // Before the fix: listener count would grow with each cycle
      const EXPECTED_LISTENERS_PER_CYCLE = 1 // only 'error' listener in RTU
      const CYCLE_COUNT = 5

      // Verify listener counts remain constant (primary regression test)
      expect(listenerCounts).toEqual(Array(CYCLE_COUNT).fill(EXPECTED_LISTENERS_PER_CYCLE))

      // Verify no listener accumulation - the most important behavior
      const minCount = Math.min(...listenerCounts)
      const maxCount = Math.max(...listenerCounts)
      expect(maxCount).toBe(minCount) // All counts should be equal (no growth)
      expect(maxCount).toBe(EXPECTED_LISTENERS_PER_CYCLE) // Should match expected count
    })
  })

  describe('request/response handling', () => {
    beforeEach(async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0', baudRate: 9600 })
      await transport.start()
    })

    it('should register request handler', () => {
      const handler = (): Promise<Buffer> => Promise.resolve(Buffer.from([0x01, 0x03]))
      expect(() => transport.onRequest(handler)).not.toThrow()
    })

    it('should throw error when sending before start', async () => {
      const stoppedTransport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await expect(stoppedTransport.send(1, Buffer.from([0x01, 0x03]))).rejects.toThrow(
        'Transport not started'
      )
    })

    it('should resolve when sending after start', async () => {
      await expect(transport.send(1, Buffer.from([0x01, 0x03]))).resolves.toBeUndefined()
    })
  })

  describe('error handling', () => {
    it('should reject on start error', async () => {
      const { ServerSerial } = await import('modbus-serial')
      const startError = new Error('Failed to open port')

      ;(ServerSerial as any).mockImplementationOnce((_vector: any, options: any) => {
        if (options.openCallback) {
          setImmediate(() => options.openCallback(startError))
        }
        return {
          close: jest.fn(),
          on: jest.fn(),
          socks: new Map(),
        }
      })

      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await expect(transport.start()).rejects.toThrow('Failed to open port')
    })

    it('should clean up error listener when start() fails due to openCallback error', async () => {
      // Test for issue #280: RTU transport leaks 'error' event listener on initialization failure
      // When openCallback is called with an error, start() rejects but the 'error' listener
      // added on line 116 of rtu.ts is never removed, causing a memory leak
      const { EventEmitter } = await import('events')
      const { ServerSerial } = await import('modbus-serial')
      const startError = new Error('Failed to open port')
      let mockInstance: any
      ;(ServerSerial as any).mockImplementationOnce((vector: any, options: any) => {
        capturedServiceVector = vector
        eventListeners = new Map()

        // Simulate openCallback error (port can't be opened)
        if (options.openCallback) {
          setImmediate(() => options.openCallback(startError))
        }

        // Create mock that inherits from EventEmitter to support EventEmitter.prototype.removeAllListeners.call()
        const localMockInstance = Object.create(EventEmitter.prototype)
        EventEmitter.call(localMockInstance)

        // Add mock methods and properties
        localMockInstance.close = jest.fn((cb: (err: Error | null) => void) => cb(null))
        localMockInstance.socks = new Map()

        // Wrap the on() method to track listeners in both EventEmitter and test Map
        const originalOn = localMockInstance.on.bind(localMockInstance)
        localMockInstance.on = jest.fn((event: string, listener: (...args: unknown[]) => void) => {
          // Track in test Map for assertions
          if (!eventListeners.has(event)) {
            eventListeners.set(event, new Set())
          }
          eventListeners.get(event)!.add(listener)
          // Register with real EventEmitter
          return originalOn(event, listener)
        })

        mockInstance = localMockInstance
        return localMockInstance
      })

      // Spy on EventEmitter.prototype.removeAllListeners to intercept calls via .call()
      const prototypeSpy = jest.spyOn(EventEmitter.prototype, 'removeAllListeners')

      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      // Start should fail due to openCallback error
      await expect(transport.start()).rejects.toThrow('Failed to open port')

      // After the fix: removeAllListeners('error') should be called during failed start
      // Before the fix: no cleanup happens, 'error' listener remains on the server instance
      expect(prototypeSpy).toHaveBeenCalledWith('error')

      // Verify that the 'error' listener was actually removed from EventEmitter
      expect(mockInstance.listenerCount('error')).toBe(0)

      // Clean up spy
      prototypeSpy.mockRestore()
    })

    it('should reject on stop error', async () => {
      const { ServerSerial } = await import('modbus-serial')
      const closeError = new Error('Failed to close port')
      let closeCallback: ((err: Error | null) => void) | undefined
      ;(ServerSerial as any).mockImplementationOnce((_vector: any, options: any) => {
        if (options.openCallback) {
          setImmediate(() => options.openCallback(null))
        }
        return {
          close: jest.fn((cb: (err: Error | null) => void) => {
            closeCallback = cb
          }),
          on: jest.fn(),
          removeAllListeners: jest.fn(),
          socks: new Map(),
        }
      })

      const testTransport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await testTransport.start()

      const stopPromise = testTransport.stop()
      setImmediate(() => closeCallback?.(closeError))

      await expect(stopPromise).rejects.toThrow('Failed to close port')
    })

    it('should handle error event', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      let errorHandler: ((err: Error) => void) | undefined

      const { ServerSerial } = await import('modbus-serial')
      ;(ServerSerial as any).mockImplementationOnce((_vector: any, options: any) => {
        if (options.openCallback) {
          setImmediate(() => options.openCallback(null))
        }
        return {
          close: jest.fn((cb: (err: Error | null) => void) => cb(null)),
          on: jest.fn((event: string, handler: any) => {
            if (event === 'error') {
              errorHandler = handler
            }
          }),
          removeAllListeners: jest.fn(),
          socks: new Map(),
        }
      })

      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()

      // Trigger error event
      const testError = new Error('Serial port error')
      errorHandler?.(testError)

      expect(consoleErrorSpy).toHaveBeenCalledWith('RTU transport error:', testError)
      consoleErrorSpy.mockRestore()
    })
  })

  describe('stop() during initialization', () => {
    // Test for issue #297: stop() returned early while the port was still opening, so the
    // openCallback that fired afterwards marked the stopped transport as started.

    // The next ServerSerial stays "opening" until the test calls pending.openCallback()
    const mockPortStillOpening = async (): Promise<{
      server: EventEmitter & { close: jest.Mock<(cb?: (err: Error | null) => void) => void> }
      openCallback: (err: Error | null) => void
    }> => {
      const { ServerSerial } = await import('modbus-serial')
      const pending = {} as any
      ;(ServerSerial as any).mockImplementationOnce((_vector: any, options: any) => {
        pending.openCallback = options.openCallback
        pending.server = Object.assign(new EventEmitter(), {
          close: jest.fn((cb?: (err: Error | null) => void) => cb?.(null)),
          socks: new Map(),
        })
        return pending.server
      })
      return pending
    }

    it('should reject start() and remove listeners when stop() is called while the port opens', async () => {
      const pending = await mockPortStillOpening()
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      const startResult = transport.start().then(
        () => 'started',
        (err: Error) => err.message
      )
      const stopped = transport.stop()
      pending.openCallback(null) // the port finishes opening after the call of stop()
      await stopped

      expect(await startResult).toBe('Transport stopped during initialization')
      expect(pending.server.listenerCount('error')).toBe(0)
    })

    it('should stay stopped when the port finishes opening after stop()', async () => {
      const pending = await mockPortStillOpening()
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      const startResult = transport.start().catch(() => undefined)
      const stopped = transport.stop()
      pending.openCallback(null)
      await stopped
      await startResult

      await expect(transport.send(1, Buffer.from([0x01, 0x03]))).rejects.toThrow(
        'Transport not started'
      )
    })

    it('should resolve stop() only after the opened port is closed', async () => {
      const pending = await mockPortStillOpening()
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      const startResult = transport.start().catch(() => undefined)
      let isStopped = false
      const stopped = transport.stop().then(() => {
        isStopped = true
      })
      await new Promise((resolve) => setImmediate(resolve))
      expect(pending.server.close).not.toHaveBeenCalled() // nothing is open yet
      expect(isStopped).toBe(false)

      pending.openCallback(null)
      await Promise.all([startResult, stopped])

      expect(pending.server.close).toHaveBeenCalledTimes(1)
    })

    it('should reject stop() when closing the opened port fails, and try again on the next stop()', async () => {
      const closeError = new Error('Failed to close port')
      const pending = await mockPortStillOpening()
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      const settled = Promise.allSettled([transport.start(), transport.stop(), transport.stop()])
      pending.server.close.mockImplementationOnce((cb) => cb?.(closeError))
      pending.openCallback(null)
      const [start, ...stops] = await settled

      expect(start.status).toBe('rejected')
      const failed = { status: 'rejected', reason: closeError }
      expect(stops).toEqual([failed, failed])
      await expect(transport.start()).rejects.toThrow('Transport already started')

      await expect(transport.stop()).resolves.toBeUndefined()
      expect(pending.server.close).toHaveBeenCalledTimes(2)
    })

    it('should stop waiting for a port that does not open before the timeout', async () => {
      jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] })
      try {
        const pending = await mockPortStillOpening()
        transport = new RtuTransport({ port: '/dev/ttyUSB0' })
        const settled = Promise.allSettled([transport.start(), transport.stop()])

        jest.advanceTimersByTime(10000)
        const [start, stop] = await settled

        expect(start.status).toBe('rejected')
        expect(stop.status).toBe('fulfilled')
        expect(jest.getTimerCount()).toBe(0)

        // A port that opens after the timeout is still closed, and a new start() is not affected
        await transport.start()
        pending.openCallback(null)
        await new Promise((resolve) => setImmediate(resolve))
        expect(pending.server.close).toHaveBeenCalledTimes(1)
        expect(mockServerInstance.close).not.toHaveBeenCalled()
        await expect(transport.send(1, Buffer.from([0x01, 0x03]))).resolves.toBeUndefined()
      } finally {
        jest.useRealTimers()
      }
    })

    it('should log when closing a port that opened after the timeout fails', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] })
      try {
        const closeError = new Error('Failed to close port')
        const pending = await mockPortStillOpening()
        transport = new RtuTransport({ port: '/dev/ttyUSB0' })
        const settled = Promise.allSettled([transport.start(), transport.stop()])
        jest.advanceTimersByTime(10000)
        await settled

        pending.server.close.mockImplementation((cb) => cb?.(closeError))
        pending.openCallback(null)
        await new Promise((resolve) => setImmediate(resolve))

        expect(consoleErrorSpy).toHaveBeenCalledWith('RTU transport error:', closeError)
      } finally {
        jest.useRealTimers()
        consoleErrorSpy.mockRestore()
      }
    })

    it('should ignore an open error that arrives after stop()', async () => {
      const pending = await mockPortStillOpening()
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      const startResult = transport.start().then(
        () => 'started',
        (err: Error) => err.message
      )
      const stopped = transport.stop()
      pending.openCallback(new Error('Failed to open port'))
      await stopped

      expect(await startResult).toBe('Transport stopped during initialization')
      expect(pending.server.close).not.toHaveBeenCalled()
    })

    it('should reject a second start() while the first one is still opening', async () => {
      const pending = await mockPortStillOpening()
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      const firstStart = transport.start()
      await expect(transport.start()).rejects.toThrow('Transport already starting')

      pending.openCallback(null)
      await expect(firstStart).resolves.toBeUndefined()
      await expect(transport.send(1, Buffer.from([0x01, 0x03]))).resolves.toBeUndefined()
    })

    it('should allow restart after stop() during initialization', async () => {
      const first = await mockPortStillOpening()
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })

      const firstStart = transport.start().catch((err: Error) => err.message)
      const stopped = transport.stop()
      await expect(transport.start()).rejects.toThrow('Transport is stopping')
      first.openCallback(null)
      await stopped
      await transport.start() // second attempt opens normally

      expect(await firstStart).toBe('Transport stopped during initialization')
      expect(first.server.close).toHaveBeenCalledTimes(1)
      // The running transport is not affected by the cancelled attempt
      expect(mockServerInstance.close).not.toHaveBeenCalled()
      await expect(transport.send(1, Buffer.from([0x01, 0x03]))).resolves.toBeUndefined()
    })
  })

  describe('service vector', () => {
    beforeEach(async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()
    })

    it('should handle getHoldingRegister request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x03, 0x02, 0x00, 0xe6]) // Response: 230
      )
      transport.onRequest(mockHandler)

      const result = await callServiceVector<number>(
        capturedServiceVector.getHoldingRegister.bind(capturedServiceVector),
        0,
        1
      )

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      expect(result).toEqual(230)
    })

    it('should handle getInputRegister request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x04, 0x02, 0x00, 0x34]) // Response: 52
      )
      transport.onRequest(mockHandler)

      const result = await callServiceVector<number>(
        capturedServiceVector.getInputRegister.bind(capturedServiceVector),
        0,
        1
      )

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      expect(result).toEqual(52)
    })

    it('should handle getMultipleHoldingRegisters request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x03, 0x04, 0x00, 0xe6, 0x00, 0x34]) // Response: [230, 52]
      )
      transport.onRequest(mockHandler)

      const result = await callServiceVector<number[]>(
        capturedServiceVector.getMultipleHoldingRegisters.bind(capturedServiceVector),
        0,
        2,
        1
      )

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      expect(result).toEqual([230, 52])
    })

    it('should handle getMultipleInputRegisters request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x04, 0x04, 0x00, 0xe6, 0x00, 0x34]) // Response: [230, 52]
      )
      transport.onRequest(mockHandler)

      const result = await callServiceVector<number[]>(
        capturedServiceVector.getMultipleInputRegisters.bind(capturedServiceVector),
        0,
        2,
        1
      )

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      expect(result).toEqual([230, 52])
    })

    it('should handle setRegister request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x06, 0x00, 0x00, 0x00, 0xe6]) // Response
      )
      transport.onRequest(mockHandler)

      await capturedServiceVector.setRegister(0, 230, 1)

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      const request = mockHandler.mock.calls[0]?.[1]
      expect(request?.[1]).toBe(0x06) // Function code
      expect(request?.readUInt16BE(4)).toBe(230) // Value
    })

    it('should handle setRegisterArray request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x10, 0x00, 0x00, 0x00, 0x02]) // Response
      )
      transport.onRequest(mockHandler)

      await capturedServiceVector.setRegisterArray(0, [230, 52], 1)

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      const request = mockHandler.mock.calls[0]?.[1]
      expect(request?.[1]).toBe(0x10) // Function code
      expect(request?.readUInt16BE(4)).toBe(2) // Register count
    })

    it('should handle getCoil request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x01, 0x01, 0x01]) // Response: true
      )
      transport.onRequest(mockHandler)

      const result = await callServiceVector<boolean>(
        capturedServiceVector.getCoil.bind(capturedServiceVector),
        0,
        1
      )

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      expect(result).toBe(true)
    })

    it('should handle getCoil request returning false', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x01, 0x01, 0x00]) // Response: false
      )
      transport.onRequest(mockHandler)

      const result = await callServiceVector<boolean>(
        capturedServiceVector.getCoil.bind(capturedServiceVector),
        0,
        1
      )

      expect(result).toBe(false)
    })

    it('should handle getDiscreteInput request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x02, 0x01, 0x01]) // Response: true
      )
      transport.onRequest(mockHandler)

      const result = await callServiceVector<boolean>(
        capturedServiceVector.getDiscreteInput.bind(capturedServiceVector),
        0,
        1
      )

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      expect(result).toBe(true)
    })

    it('should handle setCoil request', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x05, 0x00, 0x00, 0xff, 0x00]) // Response
      )
      transport.onRequest(mockHandler)

      await capturedServiceVector.setCoil(0, true, 1)

      expect(mockHandler).toHaveBeenCalledWith(1, expect.any(Buffer))
      const request = mockHandler.mock.calls[0]?.[1]
      expect(request?.[1]).toBe(0x05) // Function code
      expect(request?.readUInt16BE(4)).toBe(0xff00) // True value
    })

    it('should handle setCoil request with false', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x05, 0x00, 0x00, 0x00, 0x00]) // Response
      )
      transport.onRequest(mockHandler)

      await capturedServiceVector.setCoil(0, false, 1)

      const request = mockHandler.mock.calls[0]?.[1]
      expect(request?.readUInt16BE(4)).toBe(0x0000) // False value
    })

    it('should throw error when request handler not set', async () => {
      await expect(
        callServiceVector(
          capturedServiceVector.getHoldingRegister.bind(capturedServiceVector),
          0,
          1
        )
      ).rejects.toThrow('No request handler set')
    })

    it('should throw error on invalid register read response', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x03, 0x02]) // Invalid: missing data
      )
      transport.onRequest(mockHandler)

      await expect(
        callServiceVector(
          capturedServiceVector.getHoldingRegister.bind(capturedServiceVector),
          0,
          1
        )
      ).rejects.toThrow('Invalid response')
    })

    it('should throw error on invalid coil read response', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x01, 0x01]) // Invalid: missing coil byte
      )
      transport.onRequest(mockHandler)

      await expect(
        callServiceVector(capturedServiceVector.getCoil.bind(capturedServiceVector), 0, 1)
      ).rejects.toThrow('Invalid response')
    })

    it('should throw error on undefined byte count in register response', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x03]) // Invalid: undefined byte count
      )
      transport.onRequest(mockHandler)

      await expect(
        callServiceVector(
          capturedServiceVector.getHoldingRegister.bind(capturedServiceVector),
          0,
          1
        )
      ).rejects.toThrow('Invalid response')
    })

    it('should throw error on undefined coil byte in coil response', async () => {
      const mockHandler = jest.fn<RequestHandler>().mockResolvedValue(
        Buffer.from([0x01, 0x01, 0x01]) // Invalid: undefined coil byte at index 3
      )
      transport.onRequest(mockHandler)

      await expect(
        callServiceVector(capturedServiceVector.getCoil.bind(capturedServiceVector), 0, 1)
      ).rejects.toThrow('Invalid response')
    })
  })

  describe('configuration', () => {
    it('should pass port to ServerSerial', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          path: '/dev/ttyUSB0',
        }),
        expect.any(Object)
      )
    })

    it('should pass baud rate to ServerSerial', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0', baudRate: 19200 })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          baudRate: 19200,
        }),
        expect.any(Object)
      )
    })

    it('should pass parity to ServerSerial', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0', parity: 'even' })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          parity: 'even',
        }),
        expect.any(Object)
      )
    })

    it('should pass data bits to ServerSerial', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0', dataBits: 7 })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          dataBits: 7,
        }),
        expect.any(Object)
      )
    })

    it('should pass stop bits to ServerSerial', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0', stopBits: 2 })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          stopBits: 2,
        }),
        expect.any(Object)
      )
    })

    it('should listen to all unit IDs by default', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          unitID: 255,
        }),
        expect.any(Object)
      )
    })

    it('should default to lock: true when not specified', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        expect.objectContaining({
          lock: true,
        })
      )
    })

    it('should pass lock: false when specified', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0', lock: false })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        expect.objectContaining({
          lock: false,
        })
      )
    })

    it('should pass lock: true when explicitly specified', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({ port: '/dev/ttyUSB0', lock: true })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        expect.objectContaining({
          lock: true,
        })
      )
    })

    it('should pass lock option with all other serial parameters', async () => {
      const { ServerSerial } = await import('modbus-serial')
      transport = new RtuTransport({
        port: '/dev/ttyUSB0',
        baudRate: 19200,
        parity: 'even',
        dataBits: 8,
        stopBits: 2,
        lock: false,
      })
      await transport.start()

      expect(ServerSerial).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          path: '/dev/ttyUSB0',
          baudRate: 19200,
          parity: 'even',
          dataBits: 8,
          stopBits: 2,
          unitID: 255,
        }),
        expect.objectContaining({
          lock: false,
        })
      )
    })
  })

  describe('two stop() calls at the same time', () => {
    // Issue #272: the second call closed the server again, which fails
    let closeCallbacks: Array<(err: Error | null) => void>

    beforeEach(async () => {
      closeCallbacks = []
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()
      mockServerInstance.close.mockImplementation((cb: (err: Error | null) => void) =>
        closeCallbacks.push(cb)
      )
    })

    it('should close the server once and resolve both after it is closed', async () => {
      let resolved = 0
      const stops = [transport.stop(), transport.stop()].map((stop) => stop.then(() => resolved++))
      await new Promise((resolve) => setImmediate(resolve))
      expect(resolved).toBe(0)

      closeCallbacks[0]?.(null)
      await Promise.all(stops)

      expect(closeCallbacks).toHaveLength(1)
    })

    it('should reject both when closing fails, and try again on the next stop()', async () => {
      const closeError = new Error('Failed to close port')
      const stops = Promise.allSettled([transport.stop(), transport.stop()])
      closeCallbacks[0]?.(closeError)

      const failed = { status: 'rejected', reason: closeError }
      expect(await stops).toEqual([failed, failed])
      expect(mockServerInstance.listenerCount('error')).toBe(1) // the server is still running

      const retry = transport.stop()
      closeCallbacks[1]?.(null)
      await expect(retry).resolves.toBeUndefined()
    })
  })

  describe('edge cases', () => {
    it('should handle stop() when server is not initialized', async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      // Don't call start(), just call stop()
      await expect(transport.stop()).resolves.not.toThrow()
    })

    it('should stop when the port is closed already, and start again', async () => {
      // serialport closes the port by itself when the adapter is unplugged
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()
      mockServerInstance.getPort = () => ({ isOpen: false })
      mockServerInstance.close.mockImplementation((cb: (err: Error | null) => void) =>
        cb(new Error('Port is not open'))
      )

      await expect(transport.stop()).resolves.toBeUndefined()
      await expect(transport.start()).resolves.toBeUndefined()
    })

    it('should handle stop() called multiple times', async () => {
      transport = new RtuTransport({ port: '/dev/ttyUSB0' })
      await transport.start()
      await transport.stop()
      // Second stop should work fine
      await expect(transport.stop()).resolves.not.toThrow()
    })
  })
})
