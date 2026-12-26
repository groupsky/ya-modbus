import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { jest } from '@jest/globals'

import { createAdapterSelections, type AdapterSelection } from './bridge-state.js'

const selection: AdapterSelection = {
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
    selections.set('meter2', { ...selection, selected: { serialNumber: 'A1' } })
    selections.set('meter2', undefined)

    expect(JSON.parse(readFileSync(join(stateDir, 'bridge-state.json'), 'utf8'))).toEqual({
      version: 1,
      adapters: { meter1: selection },
    })
    expect(readdirSync(stateDir)).toEqual(['bridge-state.json'])
    expect(createAdapterSelections(stateDir, logger).get('meter1')).toEqual(selection)
    expect(logger.warn).not.toHaveBeenCalled()
  })

  test('keeps the selections in memory without a state directory', () => {
    const selections = createAdapterSelections(undefined, logger)

    selections.set('meter1', selection)

    expect(selections.persistent).toBe(false)
    expect(selections.get('meter1')).toEqual(selection)
  })

  test.each([
    ['no JSON', '{'],
    ['another version', JSON.stringify({ version: 2, adapters: {} })],
    [
      'a selection of another form',
      JSON.stringify({ version: 1, adapters: { meter1: { ...selection, selected: {} } } }),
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
})
