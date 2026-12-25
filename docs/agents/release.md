---
paths: /lerna.json, /.github/workflows/release.yml, /.github/workflows/pkg-pr-new.yml
---

# Release Process Guidelines

Publishing packages to npm using Lerna-Lite with conventional commits. Uses npm trusted publishers with OIDC for secure, tokenless publishing with provenance.

## Release Triggers

**Production Releases**: Auto-triggered on push to main. Skipped when commit starts with `chore(release):`. Without package changes no new versions are made, but the publish step still runs.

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

`lerna publish from-package` publishes every non-private package whose package.json version is not on npm yet. It runs in every release run, also when nothing was versioned. It is skipped when main moved on during the run; the run for the newer commit publishes.

A failed publish is retried once in the same step. If it still fails, run the Release workflow manually on main BEFORE more PRs are merged. A later run publishes the missing version only if it does not bump that package again; a new bump leaves the old version as a gap on npm. Re-running the failed run does NOT help: it checks out the commit before the release commit.

## Ignored Changes

Lerna NEVER triggers releases when ONLY these files change:

- Test files, documentation, config files
- `.github/**`, `docs/**`

SEE `lerna.json` ignoreChanges configuration for complete list.

## Triggering Releases

**Production Release**: Automatic on push to main. No action needed. Run it manually on main (workflow_dispatch) ONLY to repair a failed publish.

**Preview Packages**: Automatic on pull requests via pkg.pr.new. Preview URLs posted as PR comments.

**Manual/Emergency Release**: NEVER use npm scripts named `version` or `publish` - they conflict with npm lifecycle hooks. Use npx lerna commands directly with `--yes` and `--no-private` flags.

## References

- `.github/workflows/release.yml` - Production release workflow
- `.github/workflows/pkg-pr-new.yml` - Preview packages workflow
- `docs/PUBLISHING-SETUP.md` - First-time setup and manual release procedure
- `lerna.json` - Lerna configuration and ignoreChanges
- `docs/agents/git.md` - Commit message format and conventional commits
- https://github.com/lerna-lite/lerna-lite - Official Lerna-Lite documentation
- https://github.com/stackblitz-labs/pkg.pr.new - Preview packages service
