# From a ticket to a merged PR

#128 holds the queue and what's under way. #120 holds what waits on the owner.

## Before writing code

- **A new feature starts with a plan agreed in chat:** explore, ask, then present the plan with your own design choices in it. File the ticket, or write code, once the owner agrees. Plan in the chat itself, not plan mode.
- **One branch and one PR per ticket,** from `main`. A stack of PRs is for work the owner has said may stack.
- **Aim for about 800 changed lines a PR,** not counting the generated API client and migrations. It's a strong recommendation, not a cap: a change that makes sense as one PR stays one, rather than being split to fit (owner, 2026-12-12).
- **Record every change** in a ticket. An ADR is rare, and the owner's call (`docs/agents/domain.md`).
- [Check the session](../../AGENTS.md#check-the-session) before the first code read.

## The PR

1. **Rebase onto the latest `main` before every push:** `git fetch origin main && git rebase origin/main`, then push (force with lease if the rebase rewrote commits). A PR's Chromatic builds then compare against `main` as it is. An older base can hide a Dependabot merge's visual changes until merging accepts them unseen (`.github/workflows/web.yml`, the publish job).
2. **Batch changes into few pushes.** Each one the owner approves spends Chromatic snapshots.
3. **Check the push landed:** `git ls-remote origin refs/pull/<n>/head` matches the branch. Otherwise the review reads the previous commit.
4. **Open the PR without asking,** under the headings of `.github/pull_request_template.md` (`gh pr create --body` doesn't fill them in).
5. **Run the review loop on every PR,** however small, without being asked:
   1. **Add the `claude-review` label** as soon as the PR is open. Claude's review is the default; add `codex-review` instead, or as well, when the owner asks for Codex's (both Actions workflows use [Code Review Rules](../../AGENTS.md#code-review-rules) and report through [the Actions brief](../../.github/review/brief.md)).
   2. **Wait for that run in the same turn.** Find it with `gh run list --workflow review.yml --branch <branch> --json databaseId,createdAt,status,conclusion` (`codex-review.yml` for Codex's): the newest created after the label that isn't `skipped`, then `gh run watch <id>`. Each label starts a run of both workflows, and the one it isn't for is skipped, as a draft PR's are: only skipped runs means no review ran. Don't wait for all of `gh pr checks`: Chromatic's publish stays pending until the owner approves it.
   3. **Read what it posted:** the summary (`gh pr view <n> --comments`) and the line comments (`gh api --paginate repos/{owner}/{repo}/pulls/<n>/comments`). A passed check only says the run finished, not that it found nothing.
   4. **Answer every finding:** fix it (with a test that fails without the fix, where one applies) or say why not, reply, and resolve the thread.
   5. **Fix what failed in the other checks too,** in the same push.
   6. **After any push, add the label again.** Repeat until the latest commit's review is clean, or every finding left in it was answered without a change, and its checks pass, apart from Chromatic's, which wait for the owner: five rounds at most unless the owner grants more. Then say the PR is ready, which findings you declined, and whether Chromatic waits for their approval.

   Until then the work isn't finished, so don't end the turn on "the review is running". If the review can't run or doesn't finish, say so, and don't call the PR ready.
6. **The owner merges,** and only the owner. `main` then requires the other open PRs to be rebased. Rebasing one only to catch up waits for the owner's go-ahead.

## In public

The repo is public, and so is every ticket and PR. A security one says what to change, never how a gap is used.

## The owner's list (#120)

Steps only the owner can do, questions and decisions go there as they come up. It holds open items only: remove one when it's done.
