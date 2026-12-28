---
paths: /lerna.json, /.github/workflows/release.yml, /.github/workflows/pkg-pr-new.yml
---

# Release Process Guidelines

Publishing packages to npm using Lerna-Lite with conventional commits. Uses npm trusted publishers with OIDC for secure, tokenless publishing with provenance.

## Release Triggers

**Production Releases**: Once a day (`schedule` in `.github/workflows/release.yml`) and by hand. A push to main does NOT release. With nothing to release, the run ends green before the build and the tests.

**Preview Packages (Pull Requests)**: Automatic via pkg.pr.new on pull requests. Creates temporary preview packages for testing without publishing to npm registry.

## Version Bumping

Uses independent versioning - each package maintains its own version.

Conventional commit types determine version bump. SEE docs/agents/git.md for commit message format.

ONLY changed packages, and packages that have them in `dependencies` (directly or not), get a new version. `devDependencies` do NOT count (`graphType` in `lerna.json`).

Changed files decide IF a package is released, the commit type decides the bump. A `chore:` commit that changes a source file or `package.json` of a package releases it.

A version with nothing in its changelog ("Version bump only": only a dependency changed, or only `chore:`-like commits) gets a tag and an npm version, but NO GitHub release (`skipBumpOnlyReleases`).

Workspace packages in `devDependencies` MUST have the range `*`: lerna does not update them. In `dependencies` use a caret range: lerna keeps it current. `scripts/release-config.test.mjs` checks the `devDependencies` ranges.

lerna writes the `CHANGELOG.md` files. Prettier ignores them (`.prettierignore`): NEVER format or edit them by hand.

## Publishing

`lerna publish from-package` publishes every non-private package whose package.json version is not on npm yet. It runs also when nothing was versioned: `scripts/release-needed.mjs` finds versions that are not on npm.

When main moves on before the release commit is pushed, `scripts/release-version.sh` releases nothing and the workflow starts itself again from the newest main, 3 attempts at most.

A failed run opens the issue "Release run failed" or comments on the open one.

A failed publish is retried once in the same step. If it still fails, run the Release workflow manually on main BEFORE more PRs are merged. A later run publishes the missing version only if it does not bump that package again; a new bump leaves the old version as a gap on npm.

## Ignored Changes

Lerna NEVER triggers releases when ONLY these files change:

- Test files, documentation, config files
- `.github/**`, `docs/**`

SEE `lerna.json` ignoreChanges configuration for complete list.

## Triggering Releases

**Production Release**: Automatic, once a day. Start it by hand ONLY for an urgent fix or to repair a failed release: `gh workflow run release.yml`. It releases everything that is on main.

GitHub stops the schedule after 60 days without activity in the repository: `gh workflow enable release.yml` turns it on again.

**Preview Packages**: Automatic on pull requests via pkg.pr.new. Preview URLs posted as PR comments.

**Manual/Emergency Release**: NEVER use npm scripts named `version` or `publish` - they conflict with npm lifecycle hooks. Use npx lerna commands directly with `--yes` and `--no-private` flags.

## References

- `.github/workflows/release.yml` - Production release workflow. NEVER rename it: npm trusted publishing depends on the file name
- `scripts/release-workflow.test.mjs` - Tests of the release scripts
- `.github/workflows/pkg-pr-new.yml` - Preview packages workflow
- `docs/PUBLISHING-SETUP.md` - First-time setup and manual release procedure
- `lerna.json` - Lerna configuration and ignoreChanges
- `docs/agents/git.md` - Commit message format and conventional commits
- https://github.com/lerna-lite/lerna-lite - Official Lerna-Lite documentation
- https://github.com/stackblitz-labs/pkg.pr.new - Preview packages service
