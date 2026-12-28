import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { validateConfig } from './config-validator.js'

// The bridge rejects unknown keys, so a copied README example with an old shape fails at startup
const ROOT_README = join(__dirname, '../../../../README.md')

function jsonBlocks(markdown: string): unknown[] {
  return [...markdown.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map(
    ([, block]) => JSON.parse(block ?? '') as unknown
  )
}

describe('bridge config examples in the root README', () => {
  const examples = jsonBlocks(readFileSync(ROOT_README, 'utf-8'))

  it('finds the full config and the third-party driver config', () => {
    expect(examples).toHaveLength(2)
  })

  it.each(examples.map((example, index) => ({ index, example })))(
    'accepts example $index',
    ({ example }) => {
      // An example can leave out the MQTT section, as a config file can
      const config = { mqtt: { url: 'mqtt://localhost:1883' }, ...(example as object) }

      expect(() => validateConfig(config)).not.toThrow()
    }
  )
})
