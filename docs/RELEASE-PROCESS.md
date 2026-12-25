# Release Process

Comprehensive guide to releasing packages in the ya-modbus monorepo using Lerna-Lite with conventional commits and independent versioning.

## Table of Contents

- [Overview](#overview)
- [Release Types](#release-types)
- [Independent Package Versioning](#independent-package-versioning)
- [Version Bumping Rules](#version-bumping-rules)
- [Ignored Changes](#ignored-changes)
- [How to Trigger Releases](#how-to-trigger-releases)
- [What Happens During a Release](#what-happens-during-a-release)
- [Troubleshooting](#troubleshooting)

## Overview

This project uses [Lerna-Lite](https://github.com/lerna-lite/lerna-lite) to manage releases in a monorepo containing multiple npm packages. Releases are automated through GitHub Actions workflows and use npm trusted publishers with OIDC for secure, tokenless publishing with provenance attestations.

Key features:

- **Independent versioning**: Each package maintains its own semantic version
- **Conventional commits**: Commit messages determine version bumps automatically
- **Selective publishing**: Only changed packages, and the packages that need them at runtime, are published
- **Preview packages**: Test PR changes with temporary preview packages via pkg.pr.new
- **Ignored patterns**: Tests, docs, and config changes don't trigger releases

## Release Types

### Production Releases

Production releases are published to npm with the `latest` dist-tag. The Release workflow makes one release a day with all changes that reached `main` since the last one.

**Characteristics:**

- Runs once a day, and by hand for an urgent fix
- Creates git tags for each released package (e.g., `@ya-modbus/cli@1.2.3`)
- Creates a GitHub release with the changelog for each version that lists a change in its changelog (see [Dependent Packages](#dependent-packages))
- Publishes to npm with `latest` dist-tag
- Version changes are committed back to `main`
- Includes cryptographic provenance attestations

**When it runs:**

- Every day at 03:23 UTC. GitHub can start a scheduled run later when it is busy
- By hand on `main`, for an urgent fix or to repair a failed publish (see [Release Now](#release-now))
- A push to `main` does not start it
- A run with nothing to release ends green before the build and the tests

GitHub stops scheduled workflows in a public repository after 60 days without activity in the repository. Turn the schedule on again with `gh workflow enable release.yml`, or in the Actions tab.

### Preview Packages (Pull Requests)

Preview packages allow you to test changes from pull requests before merging to `main`. These are temporary preview versions published via [pkg.pr.new](https://github.com/stackblitz-labs/pkg.pr.new) for testing and validation.

**Characteristics:**

- Automatically triggered on PR events (open, sync, reopen)
- Published to pkg.pr.new temporary registry (not npm)
- No git tags created
- No version changes committed
- Only runs for same-repository PRs (not forks)
- Installation URLs posted as PR comments by pkg.pr.new GitHub App

**When to use:**

- Testing changes before merging to main
- Getting early feedback on new features
- Validating bug fixes with specific versions
- CI/CD integration testing

**When it runs:**

- Automatically on pull request opened, synchronized, or reopened
- Only for pull requests from the same repository (not forks)

## Independent Package Versioning

This monorepo uses **independent versioning**, meaning each package maintains its own version number independent of other packages. Packages can be at different versions simultaneously.

### Example Scenario

Current state of the monorepo:

```
@ya-modbus/cli: 1.5.0
@ya-modbus/transport: 2.3.1
@ya-modbus/driver-abc: 0.4.0
```

If you make changes only to `@ya-modbus/driver-abc`:

```
@ya-modbus/cli: 1.5.0        (unchanged - NOT published)
@ya-modbus/transport: 2.3.1  (unchanged - NOT published)
@ya-modbus/driver-abc: 0.5.0 (changed - published)
```

### Benefits

- Packages evolve at their own pace
- Consumers only see relevant version changes
- Reduces unnecessary version bumps
- Clearer semantic versioning per package
- Smaller changelogs per package

### Changed Packages Only

Lerna-Lite automatically detects which packages have changed since the last release by:

1. Listing the files changed since the last release
2. Leaving out files that match an ignored pattern
3. Adding the packages that have a changed package in their `dependencies`

The commit messages then decide how big the version bump is.

**Important:** If a package and its `dependencies` did not change, it is not published, even if other packages in the monorepo are released.

### Dependent Packages

A new version of a package also gives a new version (PATCH) to each package that has it in `dependencies`, directly or through another package. The dependent then requires the new version. If nothing else changed in the dependent, its changelog says "Version bump only", and it gets a git tag and an npm version, but no GitHub release.

`devDependencies` do not count: users never install them. `peerDependencies` do not count either; no package has a workspace package there. A change in `@ya-modbus/emulator`, for example, gives no new version to the drivers that use it in their tests.

These settings in `/lerna.json` do this:

| Setting                                      | Effect                                              |
| -------------------------------------------- | --------------------------------------------------- |
| `command.version.graphType: "dependencies"`  | `lerna version` ignores `devDependencies`           |
| `command.changed.graphType: "dependencies"`  | `lerna changed` lists the same packages             |
| `command.version.skipBumpOnlyReleases: true` | No GitHub release for a "Version bump only" version |

lerna no longer updates the version ranges in `devDependencies`. So a workspace package in `devDependencies` always has the range `*`, which matches each version in the workspace:

```json
{
  "devDependencies": {
    "@ya-modbus/cli": "*",
    "@ya-modbus/emulator": "*"
  }
}
```

With a range like `^0.20.0`, npm would install an old copy from the registry as soon as the workspace version no longer matches. In `dependencies`, keep a caret range: lerna updates it. `scripts/release-config.test.mjs` checks the settings and the ranges in `devDependencies`.

## Version Bumping Rules

Lerna-Lite uses [conventional commits](https://www.conventionalcommits.org/) to automatically determine the appropriate version bump for each changed package.

### Commit Type → Version Bump

| Commit Type        | Version Bump | Example       |
| ------------------ | ------------ | ------------- |
| `feat:`            | MINOR        | 0.1.0 → 0.2.0 |
| `fix:`             | PATCH        | 0.1.0 → 0.1.1 |
| `perf:`            | PATCH        | 0.1.0 → 0.1.1 |
| `BREAKING CHANGE:` | MAJOR        | 1.2.0 → 2.0.0 |
| Any other type     | PATCH        | 0.1.0 → 0.1.1 |

- Before version 1.0.0, a breaking change gives a MINOR bump: 0.1.0 → 0.2.0.
- The commit type alone does not prevent a release. The changed files decide: a `chore:` or `refactor:` commit that changes a source file or `package.json` of a package releases it. Such commits are not in the changelog, so the version says "Version bump only" and gets no GitHub release.
- A commit that changes only ignored files releases nothing, whatever its type (see [Ignored Changes](#ignored-changes)).

### Examples

**Feature addition (MINOR bump):**

```bash
git commit -m "feat(cli): add discover command for device scanning"
# Result: @ya-modbus/cli 1.5.0 → 1.6.0
```

**Bug fix (PATCH bump):**

```bash
git commit -m "fix(driver-abc): correct CRC validation in frame parsing"
# Result: @ya-modbus/driver-abc 0.4.0 → 0.4.1
```

**Breaking change (MAJOR bump):**

```bash
git commit -m "feat(transport)!: require a timeout in createTransport

BREAKING CHANGE: createTransport() has no default timeout.
Pass a timeout in every call."
# Result: @ya-modbus/transport 2.3.1 → 3.0.0
```

**Documentation only (NO RELEASE):**

```bash
git commit -m "docs(driver-abc): update README with installation instructions"
# Result: No version bump, no publish
```

### Multiple Commits

If multiple conventional commits affect a package between releases, Lerna-Lite uses the **highest** version bump:

```bash
git commit -m "fix(cli): correct error handling"
git commit -m "feat(cli): add new export command"
git commit -m "docs(cli): update examples"
# Result: MINOR bump (feat wins over fix and docs)
# @ya-modbus/cli 1.5.0 → 1.6.0
```

## Ignored Changes

Lerna-Lite will **NOT** trigger a release if changes only affect certain file patterns. This prevents unnecessary releases for documentation updates, test changes, or configuration adjustments.

### Ignored Patterns

The following patterns are configured in `/lerna.json` under `ignoreChanges`:

```json
[
  "**/__tests__/**", // Test directories
  "**/*.test.ts", // Test files
  "**/*.spec.ts", // Spec files
  "**/*.md", // Markdown documentation
  "**/CLAUDE.md", // Agent documentation
  "**/AGENTS.md", // Agent documentation
  "**/jest.config.cjs", // Jest configuration
  "**/tsconfig*.json", // TypeScript configuration
  "**/.eslintrc*", // ESLint configuration
  "**/.prettierrc*", // Prettier configuration
  ".github/**", // GitHub workflows and config
  "docs/**" // Documentation directory
]
```

### Examples

**Scenario 1: Only documentation changed**

```bash
git commit -m "docs(cli): update README with new examples"
git commit -m "docs(driver-abc): fix typo in API documentation"
```

**Result:** No packages published (all changes match ignored patterns)

**Scenario 2: Tests and documentation changed**

```bash
git commit -m "test(transport): add unit tests for retries"
git commit -m "docs(transport): document the retry options"
```

**Result:** No packages published (all changes match ignored patterns)

**Scenario 3: Mixed changes (code + documentation)**

```bash
git commit -m "feat(cli): add discover command"
git commit -m "docs(cli): document discover command"
```

**Result:** `@ya-modbus/cli` published with MINOR bump (code change triggers release, documentation ignored)

**Scenario 4: Configuration changes only**

```bash
git commit -m "chore(driver-abc): update tsconfig.json for stricter checks"
git commit -m "chore(driver-abc): update jest config"
```

**Result:** No packages published (these config files match ignored patterns)

### Why Ignore These Patterns?

- **Tests**: Test improvements don't change package functionality for consumers
- **Documentation**: README updates don't affect package code
- **Configuration**: TypeScript, Jest, ESLint configs are development tools
- **CI/CD**: Workflow changes don't affect published packages

### Checking If Changes Will Trigger a Release

Before committing, you can check if your changes will trigger a release:

```bash
# Show what Lerna would do without making changes
npx lerna changed
```

This command lists the packages that would get a new version, including the dependent packages.

## How to Trigger Releases

### Production Release

Production releases are **fully automated**: the changes on `main` are released with the next daily run.

**Prerequisites:**

- Changes merged to `main` branch
- Changes must not be only ignored files (see [Ignored Changes](#ignored-changes))

**Process:**

1. Open a pull request with your changes
2. Wait for CI checks to pass
3. Get PR approval and merge to `main`
4. The next daily run versions, tags and publishes the packages to npm

**Nothing is released when:**

- No package changed since the last release, or only ignored files changed
- And all versions on `main` are on npm. A version that an earlier run left unpublished is published by the next run

### Release Now

For an urgent fix, do not wait for the daily run. Merge the fix, then start the workflow on `main`:

```bash
gh workflow run release.yml
```

Or in the browser: Actions → Release → Run workflow. Leave the `attempt` input at 1. The run releases everything that is on `main` and not released yet, not only the fix.

### Preview Packages (Pull Requests)

Preview packages are **automatically published** when pull requests are opened, synchronized, or reopened.

**Prerequisites:**

- Open pull request with committed changes
- Changes pushed to GitHub
- Pull request from the same repository (not a fork)

**Triggers:**

- Pull request opened
- Pull request synchronized (new commits pushed)
- Pull request reopened

**Process:**

1. Open or update a pull request
2. Preview package workflow runs automatically (fork PRs are blocked)
3. Workflow runs lint, tests, and build steps
4. Packages are built and published to pkg.pr.new
5. Installation URLs are posted as a PR comment by the pkg.pr.new GitHub App
6. Test the preview packages using the URLs provided

**What gets published:**

- Only packages with changes in the PR
- Uses pkg.pr.new temporary registry (not npm)
- Installation URLs are unique per commit
- No git tags or version commits created

**Testing new packages:**

Preview packages use the `--compact` flag which generates shorter URLs for packages already published to npm. For new packages not yet on npm:

1. The package will still be published to the preview registry
2. Install using the full URL format: `npm i https://pkg.pr.new/[org]/[repo]/[package-name]@[commit]`
3. Once the package is first published to npm (via production release), subsequent previews use shorter compact URLs

**Note:** Preview packages are temporary and intended for testing only. They are not published to the npm registry and do not affect production versions.

### Manual/Emergency Release

In rare cases, you may need to publish manually from your local machine.

**Prerequisites:**

- NPM authentication: `npm login`
- GitHub token: `export GH_TOKEN=your_token`
- Clean working tree (no uncommitted changes)
- Dependencies installed: `npm ci`
- Tests passing: `npm test`

**Commands:**

```bash
# Build all packages
npm run build

# Run tests
npm run test

# Version packages (creates git tags and GitHub releases)
npx lerna version --yes --no-private --sync-workspace-lock

# Publish to npm
npx lerna publish from-package --yes --no-private
```

**Important notes:**

- Manual releases do NOT include provenance attestations
- Use automated workflows whenever possible for security
- See `/docs/PUBLISHING-SETUP.md` for detailed manual release instructions

## What Happens During a Release

Understanding the release process helps troubleshoot issues and set expectations.

### Production Release Flow

1. **Trigger**: Daily schedule, or a start by hand
2. **Checkout**: Workflow checks out the newest `main` with full git history
3. **Setup**: Node.js and npm dependencies installed
4. **Check**: `scripts/release-needed.mjs` looks for new versions to make and for versions that are not on npm. If there are none, the run skips steps 5 to 8 and ends green
5. **Build**: All packages built (`npm run build`)
6. **Test**: Full test suite runs (`npm run test:ci`)
7. **Version** (`scripts/release-version.sh`):
   - Lerna analyzes conventional commits since last release
   - Determines which packages changed
   - Calculates version bumps for each package
   - Updates package.json files
   - Creates git tags (e.g., `@ya-modbus/cli@1.6.0`)
   - Generates changelogs
   - Creates GitHub releases for the versions that list a change in their changelog
   - Commits version changes to `main`
   - If another commit reached `main` during the run, nothing is released, and the workflow starts again from the newest `main`. It fails when this happens in 3 runs one after the other
8. **Publish** (runs also when nothing was versioned):
   - Authenticates to npm using OIDC (trusted publishers)
   - Publishes every non-private package whose `package.json` version is not on npm yet, with `latest` dist-tag (this includes a version that an earlier failed run did not publish, if no newer version replaced it)
   - Retries once when the publish fails
   - Includes provenance attestations
9. **Success**: Packages available on npm
10. **Container image**: The bridge image is pushed if the image of the current version does not exist yet
11. **Failure**: When a job of the run fails, reaches its time limit or is cancelled, the workflow opens the issue "Release run failed" with a link to the run. If that issue is already open, the workflow comments on it

### Preview Package Flow

1. **Trigger**: Pull request event (open, sync, or reopen)
2. **Fork check**: Workflow verifies PR is from same repository (blocks forks for security)
3. **Checkout**: Workflow checks out PR merge commit (tests integration with base branch)
4. **Setup**: Node.js and npm dependencies installed
5. **Lint**: Code linting runs (`npm run lint`)
6. **Test**: Full test suite runs (`npm run test:ci`)
7. **Build**: All packages built (`npm run build`)
8. **Publish**:
   - Publishes changed packages to pkg.pr.new via installed GitHub App
   - Uses `--compact` flag for shorter URLs (requires packages published to npm)
   - NO git tags created
   - NO version commits pushed
   - NO npm registry publishing
9. **PR comment**: pkg.pr.new GitHub App posts installation URLs as a PR comment
10. **Success**: Preview packages available via pkg.pr.new URLs

**Key differences from production:**

- No git tags created
- No version commits
- Published to pkg.pr.new temporary registry (not npm)
- No GitHub releases created
- Installation via unique URLs instead of version numbers
- Only runs for same-repository PRs (fork PRs are blocked)

## Troubleshooting

### No Packages Published

**Symptom:** A change is on `main`, but no packages are published.

**Possible causes:**

1. **The daily run did not start yet**
   - Solution: Wait for it, or see [Release Now](#release-now)
   - No run for more than a day: GitHub may have stopped the schedule, see [Production Releases](#production-releases)

2. **Only ignored files changed**
   - Solution: Check if changes match ignored patterns (see [Ignored Changes](#ignored-changes))
   - Run: `npx lerna changed` to see which packages would be published

3. **Only a development dependency changed**
   - A package gets no new version when a package in its `devDependencies` changes
   - See: [Dependent Packages](#dependent-packages)

4. **Changes already released**
   - Solution: Check if another workflow already published these changes
   - Review git tags: `git tag -l`

### No GitHub Release for a Version

**Symptom:** A version is on npm and has a git tag, but there is no GitHub release.

**Reason:** Its changelog says "Version bump only". Either only a dependency changed (see [Dependent Packages](#dependent-packages)), or the package has only commits that are not in the changelog, such as `chore:` or `refactor:` (see [Version Bumping Rules](#version-bumping-rules)).

### Publish Failed After Versioning

**Symptom:** "Publish to npm" step failed. The release commit and tags exist, but some versions are not on npm.

**Solution:** Start the Release workflow by hand on `main` right away, before more PRs are merged (see [Release Now](#release-now)). The next daily run also publishes a missing version, but only if it does not bump that package again.

See: `/docs/PUBLISHING-SETUP.md` → "Publish Failed After Versioning"

### Preview Package Workflow Does Not Run

**Symptom:** Preview package workflow does not run for a pull request.

**Possible causes:**

1. **Pull request from forked repository**
   - **Problem:** Preview packages do not work for PRs from forks
   - **Reason:** The workflow explicitly checks `github.event.pull_request.head.repo.full_name == github.repository` to prevent unauthorized publishing and ensure security
   - **Why this is secure:** Fork PRs could potentially publish malicious packages that might be confused with official packages
   - **Solution:** For external contributors, a maintainer must push the contributor's changes to a branch in the main repository, then the preview packages will publish automatically

2. **First-time contributor awaiting approval**
   - **Problem:** GitHub requires approval for first-time contributors to run workflows
   - **Solution:** Repository maintainer must approve the workflow run in the GitHub Actions UI

### Preview Package Build Failures

**Symptom:** Preview package workflow fails during lint, test, or build steps.

**Possible causes:**

1. **Linting errors**
   - Solution: Run `npm run lint` locally and fix issues
   - Workflow will not publish if linting fails

2. **Test failures**
   - Solution: Run `npm run test:ci` locally and fix failing tests
   - All tests must pass before publishing preview packages

3. **Build errors**
   - Solution: Run `npm run build` locally and fix build issues
   - Check for TypeScript errors or missing dependencies

### Preview Package Installation Issues

**Symptom:** Cannot install preview package using provided URL.

**Possible causes:**

1. **New package not yet on npm**
   - Solution: Use full URL format instead of compact URL
   - Format: `npm i https://pkg.pr.new/[org]/[repo]/[package-name]@[commit]`
   - See PR comment for specific instructions

2. **URL expired or incorrect**
   - Solution: Verify you're using the latest URL from the most recent PR comment
   - Each new commit generates new URLs

3. **Network or registry issues**
   - Solution: Check pkg.pr.new service status
   - Try again after a few minutes

### OIDC Authentication Failures

**Symptom:** Publish step fails with 401 authentication error.

**Possible causes:**

1. **Trusted publisher not configured**
   - Solution: Configure npm trusted publishers for each package
   - See: `/docs/PUBLISHING-SETUP.md` for setup instructions

2. **First-time package publish**
   - Solution: New packages must be published manually first
   - See: `/docs/PUBLISHING-SETUP.md` → "First-Time Package Publishing"

3. **Workflow environment not configured**
   - Solution: Ensure `npm` environment exists in repository settings
   - Go to: Settings → Environments → Create `npm` environment

4. **Wrong workflow file name**
   - Solution: Verify trusted publisher config uses `release.yml`
   - Trusted publisher config must match exact workflow filename

### Version Conflict on Publish

**Symptom:** Publish fails with "version already exists" error.

**Possible causes:**

1. **Version already published manually**
   - Solution: Check npm to see if version exists
   - If it exists, the next change of the package gives a new version

2. **Multiple workflows running simultaneously**
   - Solution: Workflows are protected by concurrency group
   - Wait for current workflow to finish before triggering another

3. **Git tags out of sync**
   - Solution: Fetch latest tags: `git fetch --tags`
   - Lerna uses git tags to determine last published version

### Getting Help

If you encounter issues not covered here:

1. Check workflow logs in GitHub Actions tab for detailed error messages
2. Review `/docs/PUBLISHING-SETUP.md` for setup requirements
3. Verify configuration in `/lerna.json`
4. Check workflow definitions in `/.github/workflows/release.yml` and `/.github/workflows/pkg-pr-new.yml`
5. Review [Lerna-Lite documentation](https://github.com/lerna-lite/lerna-lite)
6. Review [pkg.pr.new documentation](https://github.com/stackblitz-labs/pkg.pr.new)
7. Open an issue in the repository with workflow logs and error details

## Reference Documentation

- **Agent Documentation**: `/docs/agents/release.md` - Technical guidelines for AI agents
- **Publishing Setup**: `/docs/PUBLISHING-SETUP.md` - Initial configuration and manual publishing
- **Workflow Definitions**:
  - `/.github/workflows/release.yml` - Production release workflow
  - `/.github/workflows/pkg-pr-new.yml` - Preview packages workflow
- **Lerna Configuration**: `/lerna.json` - Lerna-Lite settings and ignored patterns
- **Git Guidelines**: `/docs/agents/git.md` - Commit message format and branching strategy
- **Lerna-Lite**: https://github.com/lerna-lite/lerna-lite - Official documentation
- **Conventional Commits**: https://www.conventionalcommits.org/ - Commit message specification
- **NPM Trusted Publishers**: https://docs.npmjs.com/trusted-publishers - OIDC setup guide
- **pkg.pr.new**: https://github.com/stackblitz-labs/pkg.pr.new - Preview packages service
