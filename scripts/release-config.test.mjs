import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

const packages = readdirSync('packages')
  .map((folder) => join('packages', folder, 'package.json'))
  .filter((file) => existsSync(file))
  .map((file) => ({ file, manifest: readJson(file) }))

test('lerna releases only runtime dependents and makes no GitHub release for an empty version', () => {
  const { version, changed } = readJson('lerna.json').command

  // Without it, a change in a package that others use only for development
  // gives each of them a new version with no change
  assert.equal(version.graphType, 'dependencies')
  assert.equal(version.skipBumpOnlyReleases, true)
  // `lerna changed` does not read the graphType of `lerna version`
  assert.equal(changed.graphType, version.graphType)
})

test('workspace packages in devDependencies have the range *', () => {
  const names = new Set(packages.map(({ manifest }) => manifest.name))
  const devRanges = packages.flatMap(({ file, manifest }) =>
    Object.entries(manifest.devDependencies ?? {})
      .filter(([name]) => names.has(name))
      .map(([name, range]) => ({ file, name, range }))
  )
  assert.ok(devRanges.length > 0, 'no workspace package found in devDependencies')

  // lerna does not update these ranges. When a range no longer matches the
  // workspace version, npm installs an old copy from the registry
  const wrong = devRanges
    .filter(({ range }) => range !== '*')
    .map(({ file, name, range }) => `${file}: "${name}": "${range}" must be "*"`)
  assert.deepEqual(wrong, [])
})
