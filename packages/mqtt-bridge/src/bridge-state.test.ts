import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { jest } from '@jest/globals'

import { createAdapterSelections, type AdapterSelection } from './bridge-state.js'

const selection: AdapterSelection = {
  deviceId: 'meter1',
  configured: 'usb:["1a86","7523",null,null]',
  selected: { location: 'pci-0000:00:14.0-usb-0:1:1.0-port0' },
}

describe('createAdapterSelections', () => {
  const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }
  let dir: string
  let file: string

  beforeEach(() => {
    jest.clearAllMocks()
    dir = mkdtempSync(join(tmpdir(), 'ya-modbus-state-'))
    file = join(dir, 'bridge-state.json')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  test('keeps the selections in a file, in a folder that it creates', () => {
    const stateDir = join(dir, 'a', 'b')
    const selections = createAdapterSelections(stateDir, logger)
    expect(selections.persistent).toBe(true)
    expect(selections.get('meter1')).toBeUndefined()

    selections.set('meter1', selection)
    const second = { ...selection, deviceId: '__proto__', selected: { serialNumber: 'A1' } }
    selections.set('__proto__', second)
    expect(createAdapterSelections(stateDir, logger).get('__proto__')).toEqual(second)
    selections.set('__proto__', undefined)

    expect(JSON.parse(readFileSync(join(stateDir, 'bridge-state.json'), 'utf8'))).toEqual({
      version: 1,
      adapters: [selection],
    })
    expect(statSync(join(stateDir, 'bridge-state.json')).mode & 0o777).toBe(0o600)
    expect(readdirSync(stateDir)).toEqual(['bridge-state.json'])
    expect(createAdapterSelections(stateDir, logger).get('meter1')).toEqual(selection)
    expect(logger.warn).not.toHaveBeenCalled()
  })

  test('keeps the selections in memory without a state directory', () => {
    const selections = createAdapterSelections(undefined, logger)

    selections.set('meter1', selection)

    expect(selections.persistent).toBe(false)
    expect(selections.get('meter1')).toEqual(selection)

    selections.drop('meter1')
    expect(selections.get('meter1')).toBeUndefined()
  })

  test.each([
    ['no JSON', '{'],
    ['another version', JSON.stringify({ version: 2, adapters: [] })],
    [
      'a selection of another form',
      JSON.stringify({ version: 1, adapters: [{ ...selection, selected: {} }] }),
    ],
  ])('ignores a file with %s, with one warning', (_, content) => {
    writeFileSync(file, content)
    const selections = createAdapterSelections(dir, logger)

    expect(selections.get('meter1')).toBeUndefined()
    expect(selections.get('meter2')).toBeUndefined()
    expect(logger.warn.mock.calls).toEqual([
      [`${file} is not a valid state file, the bridge ignores the selected adapters in it`],
    ])
  })

  test('changes nothing when the file cannot be read or written', () => {
    // A folder with the name of the file
    mkdirSync(file)
    const selections = createAdapterSelections(dir, logger)

    expect(selections.get('meter1')).toBeUndefined()
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('Cannot read the selected adapters: EISDIR')
    )
    expect(() => selections.set('meter1', selection)).toThrow()
    expect(selections.get('meter1')).toBeUndefined()
  })

  test('does not bring back a dropped selection that it could not delete from the file', () => {
    const selections = createAdapterSelections(dir, logger)
    selections.set('meter1', selection)
    mkdirSync(`${file}.tmp`)

    selections.drop('meter1')

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('Cannot delete a selected adapter: EISDIR')
    )
    expect(selections.get('meter1')).toBeUndefined()
    rmSync(`${file}.tmp`, { recursive: true })
    const other = { ...selection, deviceId: 'meter2' }
    selections.set('meter2', other)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ version: 1, adapters: [other] })
  })
})
