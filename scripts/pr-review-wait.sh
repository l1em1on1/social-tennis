#!/usr/bin/env bash
# Waits for the review the `claude-review` label last asked for, then prints what it posted, the threads still open
# and the checks that haven't passed (docs/agents/workflow.md, "The PR").
#
#   scripts/pr-review-wait.sh <pr>
set -euo pipefail

pr="${1:?usage: scripts/pr-review-wait.sh <pr>}"

labelled="$(gh api --paginate "repos/{owner}/{repo}/issues/$pr/events" \
  --jq '.[] | select(.event == "labeled" and .label.name == "claude-review") | .created_at' | tail -n 1)"
[ -n "$labelled" ] || { echo "#$pr has never had the claude-review label." >&2; exit 1; }
branch="$(gh pr view "$pr" --json headRefName --jq .headRefName)"

# Any label starts a run, skipped unless it's this one, and a run takes a few seconds to appear.
run=""
for _ in $(seq 12); do
  run="$(gh run list --workflow review.yml --branch "$branch" --limit 20 --json databaseId,createdAt,conclusion \
    --jq "[.[] | select(.createdAt >= \"$labelled\" and .conclusion != \"skipped\")][0].databaseId // empty")"
  [ -z "$run" ] || break
  sleep 10
done
[ -n "$run" ] || { echo "No review ran for the label added at $labelled." >&2; exit 1; }

gh run watch "$run" --interval 20 --exit-status > /dev/null \
  || { echo "The review didn't finish: gh run view $run --log-failed" >&2; exit 1; }

echo "== Review"
gh api --paginate "repos/{owner}/{repo}/issues/$pr/comments" \
  --jq ".[] | select(.created_at >= \"$labelled\" and .user.login == \"github-actions[bot]\") | .body"

echo "== Open threads (comment id, place, comment)"
# shellcheck disable=SC2016 # GraphQL's variables, not the shell's
gh api graphql --paginate -F owner='{owner}' -F repo='{repo}' -F pr="$pr" -f query='
  query($owner: String!, $repo: String!, $pr: Int!, $endCursor: String) {
    repository(owner: $owner, name: $repo) { pullRequest(number: $pr) {
      reviewThreads(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes { isResolved comments(first: 1) { nodes { databaseId path line body } } }
      }
    } }
  }' --jq '.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved | not) | .comments.nodes[0]
    | "\(.databaseId) \(.path):\(.line // "outdated")\n\(.body)\n"'

echo "== Checks not passed (Chromatic's wait for the owner)"
# `gh pr checks` exits non-zero while one is pending or failed.
{ gh pr checks "$pr" --json name,bucket,link \
  --jq '.[] | select(.bucket != "pass" and .bucket != "skipping") | "\(.bucket) \(.name) \(.link)"' || true; }
