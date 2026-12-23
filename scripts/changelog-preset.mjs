import { GetChangelogConfig } from '@lerna-lite/version'

// A closing keyword right before the issue: `Fixes #1`, or a list: `Closes #1, #2`
const CLOSING = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(#\d+(?:(?:,|,? and)\s+#\d+)*)/gi

function closedIssues({ body, footer }) {
  const lists = [...`${body ?? ''}\n${footer ?? ''}`.matchAll(CLOSING)].map(([, list]) => list)
  const issues = new Set(lists.flatMap((list) => list.match(/\d+/g)))
  return [...issues].map((issue) => ({ action: 'Closes', prefix: '#', issue }))
}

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
      // The changelog writes "closes" before every reference of a commit, and the parser takes
      // every issue after a word such as "fix" as closed. List only what GitHub closes.
      transform: async (commit, context) => {
        const transformed = await angular.writer.transform(commit, context)
        return transformed && { ...transformed, references: closedIssues(commit) }
      },
    },
  }
}
