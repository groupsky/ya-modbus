import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { suite, test } from 'node:test'

// lerna only warns that main moved on, and does not fail, when it runs in CI.
// The git identity and settings of the machine must not matter.
const ENV = {
  ...process.env,
  CI: 'true',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
}

/**
 * A bare remote and a clone of it with two released packages: `beta` has `alpha` in its
 * dependencies. `registry` is the npm registry in lerna.json.
 */
function createRepo(t, { registry = 'http://127.0.0.1:1/' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ya-modbus-release-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const remote = join(root, 'remote.git')
  const work = join(root, 'work')
  const outputFile = join(root, 'output')

  const git = (cwd, ...args) => {
    const { status, stdout, stderr } = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' })
    assert.equal(status, 0, `git ${args.join(' ')}: ${stderr}`)
    return stdout.trim()
  }
  const write = (path, content, mode) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content, { mode })
  }
  const commit = (cwd, message) => {
    git(cwd, 'add', '.')
    git(cwd, 'commit', '--quiet', '-m', message)
  }

  const { graphType, ignoreChanges, message, describeTag } = JSON.parse(
    readFileSync('lerna.json', 'utf8')
  ).command.version
  git(root, 'init', '--quiet', '--bare', '--initial-branch=main', remote)
  git(root, 'clone', '--quiet', remote, work)
  git(work, 'checkout', '--quiet', '-B', 'main')
  const writeJson = (path, content) => write(`work/${path}`, JSON.stringify(content))
  writeJson('lerna.json', {
    version: 'independent',
    npmClient: 'npm',
    command: {
      version: { conventionalCommits: true, graphType, ignoreChanges, message, describeTag },
      changed: { graphType },
      publish: { registry },
    },
  })
  writeJson('package.json', { name: 'root', private: true, workspaces: ['packages/*'] })
  writeJson('packages/alpha/package.json', { name: '@example/alpha', version: '1.0.0' })
  writeJson('packages/beta/package.json', {
    name: '@example/beta',
    version: '1.0.0',
    dependencies: { '@example/alpha': '^1.0.0' },
  })
  commit(work, 'chore: initial commit')
  git(work, 'tag', '-a', '@example/alpha@1.0.0', '-m', 'release')
  git(work, 'tag', '-a', '@example/beta@1.0.0', '-m', 'release')
  git(work, 'push', '--quiet', '--follow-tags', 'origin', 'main')

  return {
    root,
    work,
    outputFile,
    write,
    git: (...args) => git(work, ...args),
    remoteLog: () => git(remote, 'log', '--format=%s', 'main').split('\n'),
    remoteTags: () => git(remote, 'tag').split('\n'),
    /** A change in alpha that is on main */
    change(message = 'fix: repair alpha') {
      write('work/packages/alpha/index.js', `// ${message}\n`)
      commit(work, message)
      git(work, 'push', '--quiet', 'origin', 'main')
    },
    /** Shell commands with which somebody else pushes a commit to main */
    mergeByOthers: [
      `git clone --quiet '${remote}' '${root}/other'`,
      `cd '${root}/other'`,
      'echo other > other.txt',
      'git add other.txt',
      "git commit --quiet -m 'docs: merged by others'",
      'git push --quiet origin main',
    ].join(' && '),
    shell(command) {
      const { status, stderr } = spawnSync('sh', ['-c', command], { env: ENV, encoding: 'utf8' })
      assert.equal(status, 0, stderr)
    },
    output: () => (existsSync(outputFile) ? readFileSync(outputFile, 'utf8') : ''),
  }
}

/** Runs a script without blocking, so the tests run side by side and the registry can answer */
const run = (command, args, options) =>
  new Promise((done, fail) => {
    const child = spawn(command, args, options)
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (data) => (stdout += data))
    child.stderr.on('data', (data) => (stderr += data))
    child.on('error', fail)
    child.on('close', (status) => done({ status, stdout, stderr }))
  })

const releaseVersion = (repo, env = {}) =>
  run(resolve('scripts/release-version.sh'), [], {
    cwd: repo.work,
    env: { ...ENV, GITHUB_OUTPUT: repo.outputFile, ...env },
  })

const NEW_TAGS = ['@example/alpha@1.0.1', '@example/beta@1.0.1']
const released = (repo) => NEW_TAGS.filter((tag) => repo.remoteTags().includes(tag))

suite('release scripts', { concurrency: 4 }, () => {
  test('release-version pushes the release commit and the tags', async (t) => {
    const repo = createRepo(t)
    repo.change()

    const { status, stderr } = await releaseVersion(repo)

    assert.equal(status, 0, stderr)
    assert.equal(repo.output(), 'versioned=true\n')
    assert.deepEqual(released(repo), NEW_TAGS)
    assert.equal(repo.remoteLog()[0], 'chore(release): publish packages')
  })

  test('release-version does nothing without a change', async (t) => {
    const repo = createRepo(t)

    const { status, stderr } = await releaseVersion(repo)

    assert.equal(status, 0, stderr)
    assert.equal(repo.output(), '')
    assert.equal(repo.remoteLog().length, 1)
  })

  test('release-version asks for a new start when main moved on before lerna starts', async (t) => {
    const repo = createRepo(t)
    repo.change()
    repo.shell(repo.mergeByOthers)

    const { status, stderr } = await releaseVersion(repo, { ATTEMPT: '2' })

    assert.equal(status, 0, stderr)
    assert.equal(repo.output(), 'restart=true\n')
    assert.deepEqual(released(repo), [])
  })

  /** npm runs the `version` script of the root package after lerna has compared main, before the push */
  function mergeWhileLernaRuns(repo) {
    repo.write('merge.sh', `${repo.mergeByOthers}\n`)
    repo.write(
      'work/package.json',
      JSON.stringify({
        name: 'root',
        private: true,
        workspaces: ['packages/*'],
        scripts: { version: `sh '${repo.root}/merge.sh'` },
      })
    )
    repo.git('add', 'package.json')
    repo.change()
  }

  test('release-version asks for a new start when the push is rejected because main moved on', async (t) => {
    const repo = createRepo(t)
    mergeWhileLernaRuns(repo)

    const { status, stderr } = await releaseVersion(repo)

    assert.equal(status, 0, stderr)
    assert.equal(repo.output(), 'restart=true\n')
    assert.deepEqual(released(repo), [])
    assert.equal(repo.remoteLog()[0], 'docs: merged by others')
  })

  test('release-version releases when it starts again from the newest main', async (t) => {
    const repo = createRepo(t)
    repo.change()
    repo.shell(repo.mergeByOthers)
    assert.equal((await releaseVersion(repo)).status, 0)
    repo.git('pull', '--quiet', 'origin', 'main')
    rmSync(repo.outputFile)

    const { status, stderr } = await releaseVersion(repo, { ATTEMPT: '2' })

    assert.equal(status, 0, stderr)
    assert.equal(repo.output(), 'versioned=true\n')
    assert.deepEqual(released(repo), NEW_TAGS)
  })

  test('release-version fails when main moved on in the last attempt', async (t) => {
    const repo = createRepo(t)
    repo.change()
    repo.shell(repo.mergeByOthers)

    const { status, stdout } = await releaseVersion(repo, { ATTEMPT: '3' })

    assert.equal(status, 1)
    assert.match(stdout, /::error::main moved on during the run, in 3 runs/)
    assert.equal(repo.output(), '')
  })

  test('release-version accepts a commit that reaches main after the release commit', async (t) => {
    const repo = createRepo(t)
    repo.change()
    repo.write(
      'remote.git/hooks/post-receive',
      `#!/bin/sh\nunset GIT_DIR\n[ -d '${repo.root}/other' ] || { ${repo.mergeByOthers}; }\n`,
      0o755
    )

    const { status, stderr } = await releaseVersion(repo)

    assert.equal(status, 0, stderr)
    assert.equal(repo.output(), 'versioned=true\n')
    assert.deepEqual(repo.remoteLog().slice(0, 2), [
      'docs: merged by others',
      'chore(release): publish packages',
    ])
  })

  test('release-version fails when the push is rejected for another reason', async (t) => {
    const repo = createRepo(t)
    repo.change()
    repo.write('remote.git/hooks/pre-receive', '#!/bin/sh\nexit 1\n', 0o755)

    const { status, stdout } = await releaseVersion(repo)

    assert.equal(status, 1)
    assert.match(stdout, /::error::lerna could not release, and main did not change/)
    assert.equal(repo.output(), '')
  })

  /** A registry that knows the given versions, as `name/version` */
  async function startRegistry(t, versions, missingStatus = 404) {
    const server = createServer((request, response) => {
      response.statusCode = versions.includes(decodeURIComponent(request.url.slice(1)))
        ? 200
        : missingStatus
      response.end('{}')
    })
    await new Promise((done) => server.listen(0, '127.0.0.1', done))
    t.after(() => server.close())
    return `http://127.0.0.1:${server.address().port}/`
  }

  const releaseNeeded = (repo) =>
    run(process.execPath, [resolve('scripts/release-needed.mjs')], {
      cwd: repo.work,
      env: { ...ENV, GITHUB_OUTPUT: repo.outputFile },
    })

  const ALL_VERSIONS = ['@example/alpha/1.0.0', '@example/beta/1.0.0']

  test('release-needed says no when nothing changed and all versions are on npm', async (t) => {
    const repo = createRepo(t, { registry: await startRegistry(t, ALL_VERSIONS) })

    const { status, stdout } = await releaseNeeded(repo)

    assert.equal(status, 0)
    assert.match(stdout, /Nothing to release/)
    assert.equal(repo.output(), 'needed=false\n')
  })

  test('release-needed lists the changed package and its dependents', async (t) => {
    const repo = createRepo(t, { registry: await startRegistry(t, ALL_VERSIONS) })
    repo.change()

    const { stdout } = await releaseNeeded(repo)

    assert.match(stdout, /New versions to make: 2\n {2}@example\/alpha\n {2}@example\/beta\n/)
    assert.equal(repo.output(), 'needed=true\n')
  })

  test('release-needed finds a version that an earlier run left unpublished', async (t) => {
    const repo = createRepo(t, { registry: await startRegistry(t, ['@example/alpha/1.0.0']) })

    const { stdout } = await releaseNeeded(repo)

    assert.match(stdout, /Versions that are not on npm: 1\n {2}@example\/beta@1\.0\.0\n/)
    assert.equal(repo.output(), 'needed=true\n')
  })

  test('release-needed says yes when it cannot check', async (t) => {
    const registryError = createRepo(t, { registry: await startRegistry(t, [], 503) })
    await releaseNeeded(registryError)
    assert.equal(registryError.output(), 'needed=true\n')

    const lernaError = createRepo(t, { registry: await startRegistry(t, ALL_VERSIONS) })
    const manifest = readFileSync(join(lernaError.work, 'packages/alpha/package.json'), 'utf8')
    // Two packages with the same name
    lernaError.write('work/packages/beta/package.json', manifest)
    const { stdout } = await releaseNeeded(lernaError)
    assert.match(stdout, /"lerna changed" failed: .*ENAME/s)
    assert.equal(lernaError.output(), 'needed=true\n')
  })
})

/** Runs report-release-failure.sh with a fake gh that finds `openIssue` and writes its calls */
function reportFailure(t, openIssue) {
  const root = mkdtempSync(join(tmpdir(), 'ya-modbus-report-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const calls = join(root, 'calls')
  writeFileSync(
    join(root, 'gh'),
    `#!/bin/sh\necho "$@" >> '${calls}'\nif [ "$1" = api ]; then echo '${openIssue}'; fi\n`,
    { mode: 0o755 }
  )
  const { status, stderr } = spawnSync(resolve('scripts/report-release-failure.sh'), {
    env: {
      ...process.env,
      PATH: `${root}${delimiter}${process.env.PATH}`,
      GH_REPO: 'example/example',
      RUN_URL: 'https://example.com/runs/1',
      RESULTS: 'release failure',
    },
    encoding: 'utf8',
  })
  assert.equal(status, 0, stderr)
  return readFileSync(calls, 'utf8')
}

test('report-release-failure opens an issue with the link to the run', (t) => {
  const calls = reportFailure(t, '')
  assert.match(calls, /^api .*repos\/example\/example\/issues .*creator=github-actions\[bot\]/)
  assert.match(calls, /^issue create --title Release run failed .*https:\/\/example\.com\/runs\/1/m)
  assert.match(calls, /release failure/)
})

test('report-release-failure comments on the open issue', (t) => {
  const calls = reportFailure(t, '12')
  assert.match(calls, /^issue comment 12 .*https:\/\/example\.com\/runs\/1/m)
  assert.doesNotMatch(calls, /issue create/)
})
