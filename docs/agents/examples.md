# Package Compatibility Examples

## Purpose

Examples verify dual CommonJS/ESM package support across module systems.

## Dynamic Package Coverage

The `examples/verify-coverage.js` script automatically discovers all publishable packages.

BEFORE modifying consumer examples:
→ RUN `node examples/verify-coverage.js` to see current coverage
→ UNDERSTAND which packages are missing from which consumers

## Adding New Packages

When creating a new publishable package:

1. Package will be auto-detected by `verify-coverage.js`
2. CI WILL FAIL until package is added to all 4 consumer examples
3. ADD package to each consumer's `package.json` using `file:` protocol
4. IMPORT at least one export in each test file. In the JavaScript consumers, ADD the whole module object to `packages` (`cjs-consumer/test.js`) and `modules` (`esm-consumer/test.mjs`), which are checked for a default export
5. RUN `examples/run-all.sh` to verify

## Bin-only Packages

Packages with a `bin` field and no `main` or `exports` (the unscoped `npx` wrappers, see docs/agents/package-creation.md) have nothing to import.

`verify-coverage.js` skips them automatically:
→ DO NOT add them to consumer examples
→ Their executables are covered by `npm run validate:bins`

A package with `bin` AND `main` or `exports` is NOT bin-only and MUST be covered like any other package.

## Modifying Consumer Examples

NEVER remove package dependencies from consumer examples.

ALWAYS maintain coverage of ALL publishable packages (except bin-only) in ALL consumers.

If removing a package from examples:
→ Package MUST be marked `private: true` in its package.json
→ UPDATE `verify-coverage.js` if consumer list changes

## Test Requirements

Each consumer example MUST:

- Include ALL publishable packages (except bin-only) in dependencies
- Import from ALL packages (except bin-only) in test file
- Import named exports, or the whole module object (`import * as`, `require()`). NEVER a default import: no package has a default export
- Pass TypeScript compilation (TypeScript consumers only)
- Execute successfully at runtime

See: `examples/README.md` for usage and troubleshooting
See: Research summary from PR for best practices and tooling recommendations

## CI Integration

The Package Compatibility job in CI runs these steps in order:

1. Type-check all source and test files (`npm run typecheck:tests`); the package `typecheck` scripts skip `*.test.ts`
2. Build all packages (`npm run build`)
3. Validate package exports with publint (`npm run validate:publint`)
4. Validate TypeScript types with arethetypeswrong (`npm run validate:attw`); for bin-only packages it reports "does not contain types" and still exits 0
5. Check that built files import only declared packages (`npm run validate:dist-imports`)
6. Run consumer examples (`examples/run-all.sh`)

This provides layered verification: static analysis → type checking → runtime testing.
The examples link the packages from the monorepo, so they cannot catch an undeclared dependency. Step 5 does.
