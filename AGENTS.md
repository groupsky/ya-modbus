# ya-modbus

TypeScript monorepo using npm workspaces.

## Required Pre-Task Checklist

Before starting work, ensure you've read the relevant documentation to stay aligned with project patterns.

1. IDENTIFY your task type from the list below
2. READ the corresponding documentation file COMPLETELY
3. VERIFY you understand the requirements
4. BEGIN implementation

Reading task-specific documentation prevents implementation errors and ensures your work aligns with established patterns.

---

## Required Reading by Task

The files in docs/agents/ are also Claude Code's rules (.claude/rules/agents links to docs/agents). Most files start with a `paths:` line that says which files they cover. Agents that do not load .claude/rules (for example Codex): BEFORE you edit a file, READ every docs/agents/\*.md whose `paths:` match it, and the files the list below names for your task.

**Before making ANY changes (commits, branches, PRs):**
→ READ docs/agents/git.md (Branching, commits, PRs)

**Before writing ANY test:**
→ READ docs/agents/testing.md (TDD, behavior tests, mocking)

**Before writing ANY production code:**
→ READ docs/agents/code-quality.md (DRY, KISS, file limits)

**Before fixing a bug:**
→ READ docs/agents/bug-fixing.md (Root cause, regression tests, commit discipline)

**Before refactoring code:**
→ READ docs/agents/refactoring.md (Coverage, safe patterns, when not to refactor)

**Before updating dependencies:**
→ READ docs/agents/dependencies.md (Semver, breaking changes, security)

**Before developing a driver:**
→ READ docs/agents/driver-development.md (Architecture, data points)

**Before creating a new package:**
→ READ docs/agents/package-creation.md

**Before changing the consumer examples (examples/) or adding a package:**
→ READ docs/agents/examples.md

**Before publishing/releasing packages:**
→ READ docs/agents/release.md (Lerna-Lite, versioning, npm publishing)

**Before modifying these docs:**
→ READ docs/agents/agent-docs.md

**Before modifying CI/CD:**
→ READ docs/agents/workflows.md

**For architecture questions:**
→ READ docs/ARCHITECTURE.md

---

## Privacy: this repository is public

- NEVER add a real serial number, MAC address, IP address, private host name, private network name (VPN, tailnet, Wi-Fi), home path, secret (token, password, private key), private name of a person, or the name, issue or link of a private repository. This holds for code, tests, fixtures, docs, commits, branch names, PRs and issues.
- Use made-up identifiers in tests and docs (IP addresses from the example ranges `192.168.1.0/24` or `192.0.2.0/24`, made-up serials). Loopback addresses in tests, device model names and measured values without device identifiers are fine.
- Readings from a real device go anywhere in the repo, PRs or issues only without its serial or address.
