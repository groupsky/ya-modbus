import { EventEmitter } from 'node:events'

import { program } from './program.js'

jest.mock('modbus-serial')
jest.mock('chalk')
jest.mock('cli-table3')

interface Report {
  results: { address: number; success: boolean; timing: number }[]
}

// The transport waits for late replies before the read after a timeout. That wait made a good
// register look as slow as the timeout.
it('shows the time of a good register right after a silent one without the wait', async () => {
  jest.useFakeTimers()
  const log = jest.spyOn(console, 'log').mockImplementation()
  jest.requireMock<jest.Mock>('modbus-serial').mockImplementation(() =>
    Object.assign(new EventEmitter(), {
      isOpen: true,
      connectRTUBuffered: () => Promise.resolve(),
      setTimeout: jest.fn(),
      setID: jest.fn(),
      close: (done: () => void) => done(),
      // Register 0 is silent, the others answer after 20 ms
      readHoldingRegisters: (address: number) =>
        new Promise((resolve, reject) => {
          if (address === 0) {
            const error = Object.assign(new Error('Timed out'), { errno: 'ETIMEDOUT' })
            setTimeout(() => reject(error), 1000)
          } else {
            setTimeout(() => resolve({ buffer: Buffer.from([0, 1]) }), 20)
          }
        }),
    })
  )

  try {
    const args = '--port /dev/ttyUSB0 --slave-id 1 --end 2 --batch 1 --format json'.split(' ')
    const done = program.parseAsync(['node', 'ya-modbus-profile', ...args])
    await jest.runAllTimersAsync()
    await done

    const report = JSON.parse(log.mock.calls[0]?.[0] as string) as Report
    expect(report.results).toMatchObject([
      { address: 0, success: false, timing: 3200 }, // 3 attempts, and 2 pauses of 100 ms
      { address: 1, success: true, timing: 20 },
      { address: 2, success: true, timing: 20 },
    ])
  } finally {
    log.mockRestore()
    jest.useRealTimers()
  }
})
