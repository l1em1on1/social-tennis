---
status: accepted
---

# CI and releases

The repository is public, deploys to a real subscription, and has one maintainer. The workflows say what they do in their own headers, and `docs/architecture.md` ("CI", "Release flow") shows how they fit. This records the choices a reader would otherwise undo.

## Decision

**Checks**

- **Every check reports on every pull request.** The check workflows have no `paths` filter: GitHub leaves a path-skipped required check pending, which blocks the merge. Each job skips itself with `if` instead.
- **A job runs unless the changed-paths job says there is nothing to do,** so a broken detector runs everything.
- **Actions are pinned by commit SHA, and images by digest.** A moved tag can't change what runs.
- **Claude's review is on request and is advice.** It runs when someone with write access adds the label, and its check is never required. It runs on `pull_request_target`, so the workflow and its configuration come from `main`, and it builds and runs nothing from the pull request.

**Releases**

- **Publishing and deploying are apart.** A merge that changes an app publishes its images, tagged with the commit. Nothing is deployed until someone runs the workflow and the owner approves it.
- **A release is a `terraform apply` with different images,** so a change to the infrastructure takes the same path, and a rollback is the same run with an earlier commit.
- **Only code on `main`, and by digest.** The plan resolves each tag to a digest, and the apply runs exactly those images.
- **The plan is not saved.** It would hold secrets, and a public repository's artifacts can be downloaded. The apply plans again.
- **Back up, then apply.** A failed backup deploys nothing.
- **Credentials exist only where a deploy runs.** Azure trusts a short-lived token from two GitHub environments, and no cloud key is stored. Deploy settings are those environments' secrets, never the repository's.
- **Two identities.** The plan runs without approval, so it may only read. The apply may change only the app's resource group, and can't grant roles.

## Turned down

- **Path filters on the workflows.** A docs-only pull request could never merge.
- **Deploying on merge.** A release should be a person's decision while the app has one maintainer.
- **Running the review on `pull_request`.** The workflow and its configuration would come from the pull request, which could then read the token.

## Consequences

- A pull request never holds a credential that can change infrastructure: against `infra/` it only formats and validates.
- Anything that needs a role granted is a step for the owner (`scripts/setup-hosting.sh`).
- A rollback past a migration also needs the dump that release took (`docs/runbooks/restore-database.md`).
