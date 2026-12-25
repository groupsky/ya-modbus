import { classifyError, ErrorType } from './error-classifier.js'

describe('classifyError', () => {
  describe('error properties, with a message that says nothing', () => {
    it.each([
      { properties: { modbusCode: 2 }, expected: ErrorType.ModbusException },
      { properties: { errno: 'ETIMEDOUT' }, expected: ErrorType.Timeout },
      { properties: { code: 'ETIMEDOUT' }, expected: ErrorType.Timeout },
      { properties: { errno: 'CRC' }, expected: ErrorType.CRC },
    ])('should classify $properties as $expected', ({ properties, expected }) => {
      expect(classifyError(Object.assign(new Error('Failed'), properties))).toBe(expected)
      // modbus-serial also rejects with plain objects
      expect(classifyError({ message: 'Failed', ...properties })).toBe(expected)
      expect(classifyError(properties)).toBe(expected)
    })

    it.each([
      { properties: { modbusCode: 4, errno: 'ETIMEDOUT' }, expected: ErrorType.ModbusException },
      { properties: { modbusCode: 11 }, expected: ErrorType.ModbusException },
      { properties: { errno: 'CRC' }, expected: ErrorType.CRC },
    ])('should trust $properties more than the text', ({ properties, expected }) => {
      expect(classifyError({ message: 'Request timeout', ...properties })).toBe(expected)
    })
  })

  describe('timeout errors', () => {
    it('should classify timeout error from message', () => {
      const error = new Error('Timed out')
      expect(classifyError(error)).toBe(ErrorType.Timeout)
    })

    it('should classify timeout error case-insensitively', () => {
      const error = new Error('Request TIMEOUT waiting for response')
      expect(classifyError(error)).toBe(ErrorType.Timeout)
    })

    it('should classify ETIMEDOUT error code', () => {
      const error = Object.assign(new Error('Connection failed'), { code: 'ETIMEDOUT' })
      expect(classifyError(error)).toBe(ErrorType.Timeout)
    })
  })

  describe('CRC errors', () => {
    it('should classify CRC error from message', () => {
      const error = new Error('Bad CRC')
      expect(classifyError(error)).toBe(ErrorType.CRC)
    })

    it('should classify checksum error', () => {
      const error = new Error('Checksum failed')
      expect(classifyError(error)).toBe(ErrorType.CRC)
    })

    it('should classify CRC error case-insensitively', () => {
      const error = new Error('Invalid crc detected')
      expect(classifyError(error)).toBe(ErrorType.CRC)
    })
  })

  describe('Modbus exception errors', () => {
    it('should classify illegal function exception', () => {
      const error = new Error('Modbus exception 1: Illegal function')
      expect(classifyError(error)).toBe(ErrorType.ModbusException)
    })

    it('should classify illegal data address exception', () => {
      const error = new Error('Modbus exception 2: Illegal data address')
      expect(classifyError(error)).toBe(ErrorType.ModbusException)
    })

    it('should classify illegal data value exception', () => {
      const error = new Error('Modbus exception 3: Illegal data value')
      expect(classifyError(error)).toBe(ErrorType.ModbusException)
    })

    it('should classify gateway path unavailable exception', () => {
      const error = new Error('Modbus exception 10: Gateway path unavailable')
      expect(classifyError(error)).toBe(ErrorType.ModbusException)
    })

    it('should classify exception from message pattern', () => {
      const error = new Error('Exception 0x02 returned')
      expect(classifyError(error)).toBe(ErrorType.ModbusException)
    })
  })

  describe('unknown errors', () => {
    it('should classify generic connection error as unknown', () => {
      const error = new Error('Port not open')
      expect(classifyError(error)).toBe(ErrorType.Unknown)
    })

    it('should classify ECONNREFUSED as unknown', () => {
      const error = Object.assign(new Error('Connection refused'), { code: 'ECONNREFUSED' })
      expect(classifyError(error)).toBe(ErrorType.Unknown)
    })

    it('should classify unexpected error message as unknown', () => {
      const error = new Error('Something went wrong')
      expect(classifyError(error)).toBe(ErrorType.Unknown)
    })
  })

  describe('edge cases', () => {
    it('should handle non-Error objects', () => {
      const error = { message: 'timeout' }
      expect(classifyError(error)).toBe(ErrorType.Timeout)
    })

    it('should handle errors without message', () => {
      const error = new Error()
      expect(classifyError(error)).toBe(ErrorType.Unknown)
    })

    it('should handle null/undefined message', () => {
      expect(classifyError({ message: null })).toBe(ErrorType.Unknown)
    })

    it.each([undefined, null, 42, {}, 'port gone'])(
      'should classify %j, which is not an error, as unknown',
      (value) => {
        expect(classifyError(value)).toBe(ErrorType.Unknown)
      }
    )
  })
})
