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
  }
}
