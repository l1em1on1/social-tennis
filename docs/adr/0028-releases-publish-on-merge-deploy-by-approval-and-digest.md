---
status: accepted
---

# Releases: images published on merge, deployed by an approved Terraform run, pinned by digest

The release flow (`deploy.yml`, #27, #104, #111, #113, #137) is described in `docs/architecture.md`, "Release flow". This records why it works that way.

- **One mechanism.** A release is a `terraform apply` with different images, so infrastructure changes and releases take the same path, and a rollback is the same run with an earlier commit.
- **Publishing and deploying are separate.** A merge that changes `web/` or `api/` publishes images tagged with its commit. Nothing is deployed until someone runs the workflow and a reviewer approves the `production` environment.
- **The newest published images, by default.** Images are built only for commits that change an app. The commits after the newest one with images changed neither app, so those images hold the same code.
- **Only code that reached `main`.** The plan job refuses a commit that isn't on `main`, even if images were published for it.
- **Images by digest.** The plan resolves each tag to its digest, and the apply job gets the same digests. It then runs exactly the images that were planned, even if a tag is pushed again in between.
- **The plan isn't uploaded.** A saved plan file contains the database password, and a public repository's artifacts can be downloaded. So the apply job plans again.
- **Credentials only where a deploy runs.** Azure trusts a short-lived OIDC token, and only for the `production-plan` and `production` environments, which both deploy from `main` only. No cloud key is stored in GitHub. The Neon and Cloudflare credentials, the alert email and the Admin addresses are secrets of those environments, not of the repository (#104, #113), so only the deploy jobs can read them. Against the infrastructure, a pull request runs only `infra.yml`'s `fmt` and `validate`, with no cloud credentials, so it never holds one that can change infrastructure.
- **Two identities: plan reads, apply stays in the app's resource group** (#111, owner, 2026-11-28). The plan job runs without approval, so it gets an identity of its own, trusted only from `production-plan`.
  - **What plan holds:** Reader, plus a custom role for the three reads of secrets that azurerm makes with the container apps, the job and the mail service. Reader alone can't plan. With Storage Blob Data Reader on the state container and `-lock=false`, it can't take the lock, and needn't: apply plans again under it.
  - **What apply holds:** Contributor on `social-tennis` only, where before it had the whole subscription. The setup wizard creates the group, and Terraform adopts it with an `import` block, because an identity scoped to a group can't create it.
  - **Both can read the subscription** (Reader), because azurerm lists Log Analytics workspaces there. Reading isn't acting.
  - **Grants stay with the owner:** apply can't grant roles, so the backup job's storage role remains an owner step.
  - **Neon:** its key is one scoped to the app's project, since Neon has no read-only key.
- **Back up, then apply** (#137). A failed backup means nothing is deployed.

**Amended (2026-12-13): only attested images are deployed.** The publish job attests each image it pushes, with `actions/attest`: SLSA build provenance that names the workflow, the commit, the ref and the runner, signed with the run's short-lived OIDC identity. The plan job runs `gh attestation verify` on each digest it resolved, and refuses an image unless `deploy.yml` attested it on a GitHub-hosted runner, from `main` and from the very commit being deployed. The publish job attests the digest its own push reported.
- **Why GitHub's attestations, not cosign with a key:** no signing key to store or rotate, and the checks are the workflow and the ref rather than a key's owner. `gh` is already on the runners, so the plan installs nothing. A public repository's attestations are free, and they go to Sigstore's public log, which shows no more than the repository already does.
- **What it costs:** images published before this have no attestation, so a deploy can only go back to images published since, for a rollback or for the code a restored dump needs. The dumps from before the migrations' reset (#354, ADR-0041) need code from before it, so this takes effect once the last of them has expired, on 2026-12-20.
