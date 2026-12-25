#!/usr/bin/env node

/**
 * Tells the Release workflow if there is something to release, so that a run
 * without work can stop before the build and the tests. Writes `needed=true` or
 * `needed=false` to GITHUB_OUTPUT.
 *
 * There is something to release when lerna would make a new version, or when a
 * version in a package.json is not on npm, because an earlier run failed. When
 * a check fails, the answer is "needed": the full run then shows the error.
 */

import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const LERNA = join(import.meta.dirname, '../node_modules/.bin/lerna')

const lerna = (...args) => spawnSync(LERNA, args, { encoding: 'utf8' })

function changedPackages() {
  const { status, stdout, stderr } = lerna('changed')
  if (status === 0) return stdout.trim().split('\n')
  // lerna exits with 1 both for "nothing changed" and for errors
  if (stderr.includes('No changed packages found')) return []
  return [`unknown, "lerna changed" failed: ${stderr.trim()}`]
}

async function isOnNpm(registry, { name, version }) {
  try {
    const url = new URL(`${name.replace('/', '%2f')}/${version}`, registry)
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    await response.body?.cancel()
    return response.ok
  } catch {
    return false
  }
}

async function unpublishedVersions() {
  const { registry } = JSON.parse(readFileSync('lerna.json', 'utf8')).command.publish
  const { status, stdout, stderr } = lerna('ls', '--json', '--loglevel', 'silent')
  if (status !== 0) return [`unknown, "lerna ls" failed: ${stderr.trim()}`]
  const packages = JSON.parse(stdout)
  const onNpm = await Promise.all(packages.map((pkg) => isOnNpm(registry, pkg)))
  return packages.filter((_, i) => !onNpm[i]).map(({ name, version }) => `${name}@${version}`)
}

const changed = changedPackages()
const unpublished = await unpublishedVersions()
const needed = changed.length + unpublished.length > 0

for (const [title, names] of [
  ['New versions to make', changed],
  ['Versions that are not on npm', unpublished],
]) {
  console.log(`${title}: ${names.length || 'none'}`)
  for (const name of names) console.log(`  ${name}`)
}
if (!needed) console.log('Nothing to release')
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `needed=${needed}\n`)
}
