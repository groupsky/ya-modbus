#!/usr/bin/env node

/**
 * Checks that every package that is published and has a `build` script is built: the files that its
 * package.json names in `main`, `module`, `types`, `exports` and `bin` exist.
 */

const fs = require('fs')
const path = require('path')

const PACKAGES_DIR = path.join(__dirname, '..', 'packages')

/** All file paths in a package.json field: a path, or an object with paths at any depth */
function filesIn(field) {
  if (typeof field === 'string') return [field]
  return Object.values(field ?? {}).flatMap(filesIn)
}

const notBuilt = []
for (const dir of fs.readdirSync(PACKAGES_DIR)) {
  const pkgPath = path.join(PACKAGES_DIR, dir, 'package.json')
  if (!fs.existsSync(pkgPath)) continue

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  if (pkg.private || !pkg.scripts?.build) continue

  const files = [pkg.main, pkg.module, pkg.types, pkg.exports, pkg.bin].flatMap(filesIn)
  if (files.some((file) => !fs.existsSync(path.join(PACKAGES_DIR, dir, file)))) {
    notBuilt.push(pkg.name)
  }
}

if (notBuilt.length > 0) {
  console.error('✗ These packages are not built:')
  notBuilt.forEach((name) => console.error(`  - ${name}`))
  console.error('Run: npm run build')
  process.exit(1)
}
