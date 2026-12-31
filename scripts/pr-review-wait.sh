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
result=""
for _ in $(seq 12); do
  run="$(gh run list --workflow review.yml --branch "$branch" --limit 20 --json databaseId,createdAt,conclusion \
    --jq "[.[] | select(.createdAt >= \"$labelled\" and .conclusion != \"skipped\")][0].databaseId // empty")"
  if [ -n "$run" ]; then
    gh run watch "$run" --interval 20 > /dev/null
    result="$(gh run view "$run" --json conclusion --jq .conclusion)"
    # Another label's run looks the same as this one until it's skipped.
    [ "$result" = skipped ] || break
  fi
  sleep 10
done
case "$result" in
  success) ;;
  "" | skipped) echo "No review ran for the label added at $labelled." >&2; exit 1 ;;
  *) echo "The review ended in $result: gh run view $run --log-failed" >&2; exit 1 ;;
esac

summary="$(gh api --paginate "repos/{owner}/{repo}/issues/$pr/comments" \
  --jq ".[] | select(.created_at >= \"$labelled\" and .user.login == \"github-actions[bot]\") | .body")"
# The workflow passes without a review when its token isn't set.
[ -n "$summary" ] || { echo "The run passed but posted no review: gh run view $run" >&2; exit 1; }
printf '== Review\n%s\n' "$summary"

# Anyone can comment on a public PR, and an agent reads this, so a stranger's comment is only a link.
echo "== Open threads (comment id, author, place, comment)"
# shellcheck disable=SC2016 # GraphQL's variables, not the shell's
gh api graphql --paginate -F owner='{owner}' -F repo='{repo}' -F pr="$pr" -f query='
  query($owner: String!, $repo: String!, $pr: Int!, $endCursor: String) {
    repository(owner: $owner, name: $repo) { pullRequest(number: $pr) {
      reviewThreads(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes { isResolved comments(first: 100) { nodes { databaseId replyTo { databaseId } url path line body authorAssociation author { __typename login } } } }
      }
    } }
  }' --jq '.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved | not) | .comments.nodes[]
    | (.author.login // "ghost") as $author
    | if (.author.__typename == "Bot" and ($author | IN("github-actions", "chatgpt-codex-connector")))
        or (.authorAssociation | IN("OWNER", "MEMBER", "COLLABORATOR"))
      then "\(.databaseId)\(if .replyTo then " reply" else "" end) \($author) \(.path):\(.line // "outdated")\n\(.body)\n"
      else "Not shown, from outside the project: \(.url)\n" end'

echo "== Checks not passed (Chromatic's wait for the owner)"
gh pr checks "$pr" --json name,bucket,link \
  --jq '.[] | select(.bucket != "pass" and .bucket != "skipping") | "\(.bucket) \(.name) \(.link)"'

# The workflow stays green when the review stops short, at a usage limit say, and comments that it did.
if grep -qE '^The code review (did not complete|finished without)' <<< "$summary"; then
  echo "The review didn't complete: its comment above says why." >&2
  exit 1
fi
