#!/usr/bin/env bash
# Replies to a review's line comment and resolves its thread. The reply comes from a file, or `-` for standard input.
#
#   scripts/pr-review-reply.sh <pr> <comment id> <file>
set -euo pipefail

usage="usage: scripts/pr-review-reply.sh <pr> <comment id> <file>"
pr="${1:?$usage}"
comment="${2:?$usage}"
file="${3:?$usage}"

# Found before replying, so a wrong id posts nothing.
# shellcheck disable=SC2016 # GraphQL's variables, not the shell's
thread="$(gh api graphql --paginate -F owner='{owner}' -F repo='{repo}' -F pr="$pr" -f query='
  query($owner: String!, $repo: String!, $pr: Int!, $endCursor: String) {
    repository(owner: $owner, name: $repo) { pullRequest(number: $pr) {
      reviewThreads(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes { id comments(first: 1) { nodes { databaseId } } }
      }
    } }
  }' --jq ".data.repository.pullRequest.reviewThreads.nodes[]
    | select(.comments.nodes[0].databaseId == ($comment | tonumber)) | .id")"
[ -n "$thread" ] || { echo "#$pr has no thread that starts with comment $comment." >&2; exit 1; }

gh api "repos/{owner}/{repo}/pulls/$pr/comments/$comment/replies" -F body=@"$file" --jq .html_url
# shellcheck disable=SC2016 # GraphQL's variables, not the shell's
gh api graphql -F thread="$thread" -f query='
  mutation($thread: ID!) { resolveReviewThread(input: { threadId: $thread }) { thread { isResolved } } }' \
  --jq '"resolved: \(.data.resolveReviewThread.thread.isResolved)"'
