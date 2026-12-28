---
paths: package.json
---

# Dependency Management Guidelines

## Semantic Versioning

- Understand MAJOR.MINOR.PATCH convention
- MAJOR: breaking changes (incompatible API)
- MINOR: backward-compatible new features
- PATCH: backward-compatible bug fixes
- Always specify range carefully: `^1.2.3` allows 1.x.x, `~1.2.3` allows 1.2.x

## Breaking Changes

- Read CHANGELOG before updating MAJOR versions
- TEST extensively after breaking changes
- Update code to use new API before merging
- Commit format: `chore(deps): update <package> to v<MAJOR> (breaking change)`
- NEVER merge without testing breaking changes

## Security Updates

- PRIORITIZE security fixes for known vulnerabilities
- PATCH updates are safe, test before deploying
- Review CVE details if unfamiliar with vulnerability
- `npm audit` shows current vulnerabilities
- Use `npm update` for safe updates, `npm install <pkg@latest>` for major versions

## Node.js Floor

- Production dependencies MUST load on the lowest supported Node.js, `22.12.0` (`engines.node` is `>=22.12.0 <26.4.0`)
- 22.12.0 is the first version that can `require()` an ES module without a flag; the CommonJS builds rely on it for ESM-only dependencies (e.g. chalk)
- Raise the floor in every package's `engines` together

## Dependency Review

- Check package maintenance status before adopting
- Verify no unused dependencies (`npm ls`, review package.json)
- Keep dev dependencies separate from production
- Avoid unnecessary transitive dependencies
- Document critical dependencies that are non-obvious

## Dependency Grouping

- GROUP interdependent packages together in dependabot.yml
- Packages with peer dependencies MUST be updated atomically (e.g., eslint + @typescript-eslint/\*)
- Monorepo packages from same source SHOULD be grouped (e.g., @lerna-lite/\*)
- Packages MUST be grouped with their corresponding @types/\* packages (e.g., js-yaml + @types/js-yaml)
- GROUP minor/patch updates only; major updates need individual review
- USE `patterns: ['@scope/*']` for scoped packages, specific names otherwise
- EXCLUDE grouped @types/\* packages from the generic npm-types group
- See `.github/dependabot.yml` groups section for examples

## Dependabot PRs

- NEVER merge before ALL CI checks pass
- No workflow approves or merges them; review and merge are manual

## Update Workflow

1. Run `npm audit` to identify issues
2. Test all affected functionality locally
3. For breaking changes: read CHANGELOG, update code first
4. Commit with clear message referencing CVE or issue
5. Run full test suite before creating PR

See: `docs/agents/git.md` for commit guidelines
See: `docs/DEPENDABOT-SETUP.md` for automated updates
