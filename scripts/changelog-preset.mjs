import { GetChangelogConfig } from '@lerna-lite/version'

export default async function createPreset() {
  const angular = await GetChangelogConfig.getChangelogConfig('angular')

  return {
    ...angular,
    commits: {
      ...angular.commits,
      // After a breaking note with a final issue reference, the parser consumes one more line.
      // Give it a blank line so it leaves the hash marker intact.
      format: '%B%n%n-hash-%n%H%n-gitTags-%n%d%n-committerDate-%n%ci',
    },
    parser: {
      ...angular.parser,
      breakingHeaderPattern: /^(\w*)(?:\((.*)\))?!: (.*)$/,
    },
    writer: {
      ...angular.writer,
      // The changelog writes "closes" before every reference of a commit. Keep only the issues
      // with a closing keyword (`Fixes #1`), not the ones that the commit only mentions (`Refs #2`).
      transform: async (commit, context) => {
        const transformed = await angular.writer.transform(commit, context)
        return (
          transformed && {
            ...transformed,
            references: transformed.references.filter(({ action }) => action),
          }
        )
      },
    },
  }
}
