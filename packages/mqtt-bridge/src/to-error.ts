import { inspect } from 'node:util'

/** The error that was thrown. Anything else becomes one: a driver of somebody else can throw it. */
export const toError = (thrown: unknown): Error =>
  thrown instanceof Error
    ? thrown
    : new Error(typeof thrown === 'string' ? thrown : inspect(thrown))
