# Issue tracker: GitHub

Issues, specs and PRs live on GitHub (`l1em1on1/social-tennis`). Use `gh` from inside the clone; it infers the repo.

- **Read** an issue: `gh issue view <n> --comments`. A bare `#42` may be an issue or a PR (one number space): try `gh pr view 42`, then `gh issue view 42`.
- **Create**, **comment**, **label**, **close**: `gh issue create|comment|edit --add-label|close`, with a heredoc for multi-line text.
- **Edit a body:** fetch it from the repo directory to a file, check the file isn't empty, then `gh issue edit <n> --body-file <file>`, or `gh pr edit` for a PR.

## For the skills

- **PRs as a request surface: no.** (`/triage` reads this flag.)
- "Publish to the issue tracker": create a GitHub issue.
- "Fetch the relevant ticket": `gh issue view <n> --comments`.
- **A ticket that blocks another** (`/to-tickets`): GitHub's native issue dependencies: `gh api --method POST repos/l1em1on1/social-tennis/issues/<blocked>/dependencies/blocked_by -F issue_id=<id>`, where the id is the blocker's from `gh api repos/l1em1on1/social-tennis/issues/<n> --jq .id`, not its number.
