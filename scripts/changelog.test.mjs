import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { updateChangelog } from '@lerna-lite/version'

test('release changelog links to breaking commits and keeps their notes', async () => {
  const rootPath = process.cwd()
  const { changelogPreset } = JSON.parse(readFileSync('lerna.json', 'utf8')).command.version
  const location = mkdtempSync(join(tmpdir(), 'ya-modbus-changelog-'))
  try {
    process.chdir(location)
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
    git('init', '--quiet')
    git('config', 'user.name', 'Test')
    git('config', 'user.email', 'test@example.com')
    const name = 'example'
    const repository = 'https://github.com/example/example'
    const manifestLocation = join(location, 'package.json')
    writeFileSync(manifestLocation, JSON.stringify({ name, version: '2.0.0', repository }))
    git('add', 'package.json')
    git('commit', '--quiet', '-m', 'chore: initial commit')
    git('tag', 'example@1.0.0')
    const messages = [
      ['fix: repair parsing'],
      ['fix!: change the default'],
      ['feat(cli)!: change the flag', 'BREAKING CHANGE: Use --host.\n\nRefs #123'],
      ['fix(cli): change a shortcut', 'BREAKING CHANGE: Use --help.\n\nCloses #124'],
      [
        'fix(cli): mention issues (#200)',
        'Same cause as the fix of #201.\n\nFixes #202\nCloses #203, closes #204, #205\nRefs #206',
      ],
    ]
    const hashes = messages.map((paragraphs) => {
      writeFileSync('fixture.txt', paragraphs[0])
      git('add', 'fixture.txt')
      // The release parser loses the hash when the message ends at the issue reference.
      execFileSync('git', ['commit', '--quiet', '--cleanup=verbatim', '-F', '-'], {
        input: paragraphs.join('\n\n'),
      })
      return git('rev-parse', 'HEAD')
    })

    const pkg = { name, location, manifestLocation, version: '2.0.0' }
    const { newEntry } = await updateChangelog(pkg, 'independent', { changelogPreset, rootPath })
    for (const hash of hashes) {
      assert.ok(newEntry.includes(`[${hash.slice(0, 7)}](${repository}/commit/${hash})`), newEntry)
    }
    assert.ok(newEntry.includes('BREAKING CHANGES'), newEntry)
    assert.ok(newEntry.includes('Use --host.'), newEntry)
    assert.ok(newEntry.includes('Use --help.'), newEntry)
    const closed = [...newEntry.matchAll(/, closes (.*)/g)].map(([, issues]) =>
      [...issues.matchAll(/\[#(\d+)\]/g)].map(([, issue]) => issue)
    )
    assert.deepEqual(closed, [['124'], ['202', '203', '204']], newEntry)
  } finally {
    process.chdir(rootPath)
    rmSync(location, { recursive: true, force: true })
  }
})
