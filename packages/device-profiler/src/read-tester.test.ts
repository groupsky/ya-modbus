import type { Transport } from '@ya-modbus/driver-types'
import { ErrorType } from '@ya-modbus/transport'

import { testRead, RegisterType } from './read-tester.js'

describe('testRead', () => {
  describe('successful reads', () => {
    it('should read holding register', async () => {
      const mockTransport: Transport = {
        readHoldingRegisters: jest.fn().mockResolvedValue(Buffer.from([0x01, 0x02])),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 100, 1)

      expect(result.success).toBe(true)
      expect(result.data).toEqual(Buffer.from([0x01, 0x02]))
      expect(result.error).toBeUndefined()
      expect(result.errorType).toBeUndefined()
      expect(mockTransport.readHoldingRegisters).toHaveBeenCalledWith(100, 1)
    })

    it('should read input register', async () => {
      const mockTransport: Transport = {
        readInputRegisters: jest.fn().mockResolvedValue(Buffer.from([0xab, 0xcd])),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Input, 200, 1)

      expect(result.success).toBe(true)
      expect(result.data).toEqual(Buffer.from([0xab, 0xcd]))
      expect(result.error).toBeUndefined()
      expect(result.errorType).toBeUndefined()
      expect(mockTransport.readInputRegisters).toHaveBeenCalledWith(200, 1)
    })

    it('should read multiple registers', async () => {
      const mockTransport: Transport = {
        readHoldingRegisters: jest.fn().mockResolvedValue(Buffer.from([0x01, 0x02, 0x03, 0x04])),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 0, 2)

      expect(result.success).toBe(true)
      expect(result.data).toEqual(Buffer.from([0x01, 0x02, 0x03, 0x04]))
      expect(mockTransport.readHoldingRegisters).toHaveBeenCalledWith(0, 2)
    })
  })

  describe('failed reads', () => {
    it('should classify timeout error', async () => {
      const mockTransport: Transport = {
        readHoldingRegisters: jest.fn().mockRejectedValue(new Error('Timed out')),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 100, 1)

      expect(result.success).toBe(false)
      expect(result.data).toBeUndefined()
      expect(result.error).toBe('Timed out')
      expect(result.errorType).toBe(ErrorType.Timeout)
    })

    it('should classify CRC error', async () => {
      const mockTransport: Transport = {
        readInputRegisters: jest.fn().mockRejectedValue(new Error('Bad CRC')),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Input, 200, 1)

      expect(result.success).toBe(false)
      expect(result.data).toBeUndefined()
      expect(result.error).toBe('Bad CRC')
      expect(result.errorType).toBe(ErrorType.CRC)
    })

    it('should classify Modbus exception error', async () => {
      const mockTransport: Transport = {
        readHoldingRegisters: jest
          .fn()
          .mockRejectedValue(new Error('Modbus exception 2: Illegal data address')),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 999, 1)

      expect(result.success).toBe(false)
      expect(result.data).toBeUndefined()
      expect(result.error).toBe('Modbus exception 2: Illegal data address')
      expect(result.errorType).toBe(ErrorType.ModbusException)
    })

    it('should give the code of a Modbus exception', async () => {
      const exception = Object.assign(new Error('Modbus exception 2'), { modbusCode: 2 })
      const mockTransport = {
        readHoldingRegisters: jest.fn().mockRejectedValue(exception),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 999, 1)

      expect(result.exceptionCode).toBe(2)
    })

    it('should classify unknown error', async () => {
      const mockTransport: Transport = {
        readHoldingRegisters: jest.fn().mockRejectedValue(new Error('Port not open')),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 100, 1)

      expect(result.success).toBe(false)
      expect(result.error).toBe('Port not open')
      expect(result.errorType).toBe(ErrorType.Unknown)
    })
  })

  describe('timing measurement', () => {
    // Fake timers also control performance.now(), so the measured time is exact
    beforeEach(() => {
      jest.useFakeTimers()
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    const after = async <T>(ms: number, finish: () => T): Promise<T> => {
      await new Promise((resolve) => setTimeout(resolve, ms))
      return finish()
    }

    it.each([
      { name: 'a read that answers at once', ms: 0 },
      { name: 'a slow read', ms: 10 },
    ])('should measure the time of $name', async ({ ms }) => {
      const mockTransport = {
        readHoldingRegisters: () => after(ms, () => Buffer.from([0x00, 0x00])),
      } as unknown as Transport

      const reading = testRead(mockTransport, RegisterType.Holding, 0, 1)
      await jest.runAllTimersAsync()

      expect(await reading).toMatchObject({ success: true, timing: ms })
    })

    it('should measure the time of a failed read', async () => {
      const mockTransport = {
        readInputRegisters: () =>
          after(10, () => {
            throw new Error('Timeout')
          }),
      } as unknown as Transport

      const reading = testRead(mockTransport, RegisterType.Input, 100, 1)
      await jest.runAllTimersAsync()

      expect(await reading).toMatchObject({ success: false, timing: 10 })
    })
  })

  describe('edge cases', () => {
    it('should handle address 0', async () => {
      const mockTransport: Transport = {
        readHoldingRegisters: jest.fn().mockResolvedValue(Buffer.from([0x00, 0x00])),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 0, 1)

      expect(result.success).toBe(true)
      expect(mockTransport.readHoldingRegisters).toHaveBeenCalledWith(0, 1)
    })

    it('should handle maximum address', async () => {
      const mockTransport: Transport = {
        readInputRegisters: jest.fn().mockResolvedValue(Buffer.from([0xff, 0xff])),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Input, 65535, 1)

      expect(result.success).toBe(true)
      expect(mockTransport.readInputRegisters).toHaveBeenCalledWith(65535, 1)
    })

    it('should handle non-Error thrown values', async () => {
      const mockTransport: Transport = {
        readHoldingRegisters: jest.fn().mockRejectedValue('String error'),
      } as unknown as Transport

      const result = await testRead(mockTransport, RegisterType.Holding, 0, 1)

      expect(result.success).toBe(false)
      expect(result.error).toBe('String error')
    })
  })
})
