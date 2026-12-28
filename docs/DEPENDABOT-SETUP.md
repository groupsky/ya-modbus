# Dependabot Setup Guide

## Overview

This repository is configured with GitHub Dependabot for automated dependency management, including grouped updates and a workflow that verifies the configuration. A maintainer reviews and merges Dependabot PRs after CI passes.

## Configuration Files

### `.github/dependabot.yml`

Main Dependabot configuration with:

- **Versioning strategy**: `widen` (library-friendly, broadens version ranges)
- **GitHub Actions updates**: Weekly grouped updates for all action versions
- **npm dependencies**: Minor and patch updates in groups:
  - `npm-production`: Production dependencies
  - `npm-eslint-ecosystem`: ESLint and typescript-eslint
  - `npm-typescript`: TypeScript, ts-node, ts-jest
  - `npm-testing`: Jest and its types
  - `npm-git-hooks`: Husky, lint-staged
  - `npm-formatting`: Prettier
  - `npm-types`: Other @types/\* packages
  - `npm-release`: semantic-release
  - `npm-lerna`: Lerna-Lite packages
  - `npm-yaml`: js-yaml and its types
  - Security updates: Not grouped (immediate individual PRs)

The `npm` entry for `/` covers the root and all workspace packages.

**Schedule**: Weekly on Mondays at 03:00 UTC

**Why `widen` strategy?**

This repository contains library packages that will be published and consumed by other projects. The `widen` versioning strategy:

- Broadens version ranges when possible (e.g., `^1.0.0` → `^1.0.0 || ^2.0.0`)
- Gives consumers more flexibility in dependency resolution
- Reduces "dependency hell" for library users
- Follows npm best practices for libraries

For comparison, `increase-if-necessary` is better for applications, while `widen` is recommended for libraries.

### Workflow

#### `dependabot-verify.yml`

Validates Dependabot configuration coverage:

- ✅ Checks all package.json files are covered
- ✅ Validates YAML syntax
- ✅ Detects duplicate directory entries
- ✅ Verifies group configurations

**Triggers**: On push to main, PR changes to dependabot.yml or package.json files, weekly schedule, manual dispatch

## Usage

### Testing Dependabot Configuration

```bash
# Check the configuration on main
gh workflow run dependabot-verify.yml

# Check workflow runs
gh run list --workflow=dependabot-verify.yml
```

### Managing Dependabot PRs

Every Dependabot PR is merged by a maintainer, only after all CI checks pass. Open Dependabot PRs are checked weekly, after the Monday run.

**Patch and minor updates**: read the changelog of production dependencies, merge after CI passes.

**Major updates**: read the changelog and the migration guide, and test the affected packages before the merge.

### Manual Dependabot Triggers

```bash
# Trigger Dependabot manually (requires GitHub CLI with Dependabot API access)
gh api -X POST /repos/{owner}/{repo}/dependabot/updates

# View Dependabot alerts
gh api /repos/{owner}/{repo}/dependabot/alerts
```

## Best Practices

1. **Review major updates carefully**: Check changelogs for breaking changes
2. **Monitor CI**: Merge a Dependabot PR only after all checks pass
3. **Check grouped PRs**: Grouped updates may include multiple dependency changes
4. **Security updates**: These are not grouped and should be reviewed promptly
5. **Keep branch protection**: Ensure required status checks prevent broken merges

## Troubleshooting

### Dependabot not creating PRs

1. Check `.github/dependabot.yml` syntax
2. Verify schedule configuration
3. Check if updates are already at latest version
4. Review Dependabot logs in Security > Dependabot

### Too many PRs

1. Adjust grouping in `.github/dependabot.yml`
2. Reduce `open-pull-requests-limit`
3. Change schedule to less frequent (e.g., monthly)
4. Use multi-ecosystem groups (future feature)

## References

- [Dependabot configuration options](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference)
- [Grouped version updates](https://github.blog/changelog/2023-06-29-grouped-version-updates-for-dependabot-public-beta/)
- [Automating Dependabot with GitHub Actions](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/automating-dependabot-with-github-actions)
- [Multi-ecosystem updates](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/configuring-multi-ecosystem-updates)

## Future Enhancements

- [ ] Multi-ecosystem groups (when stable)
- [ ] Custom merge strategies per dependency
- [ ] Automated changelog generation from Dependabot PRs
- [ ] Performance metrics tracking for dependency updates
