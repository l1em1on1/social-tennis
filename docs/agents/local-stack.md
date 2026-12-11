# Running the stack in the sandbox

What goes wrong with compose and the network in the Docker Sandbox, and the way round it.

## Docker's disk

It holds about 10 GB, and the base images take more than half. Other sessions share it.

- Run `docker system df` before every image build.
- **At most two agents build at once,** and one of them keeps a full stack up.
- **Build images one at a time:** `docker compose --profile e2e build api`, then `web-e2e`, `web-mock`, `mock-api`, with `docker builder prune -f` between. Alone on the machine, use `-af`.
- **For space, remove your own worktree's volumes and images.** The base images (`dotnet/sdk`, `playwright`, `node`, `postgres`) are everyone's, and while anyone else builds so are `docker builder prune -a` and `docker system prune`.
- **Finish with** `docker compose --profile e2e down -v --rmi local`. Without the profile, the e2e containers stay up and hold their images' layers.
- **A failed build leaves the old images running,** so check the build passed before believing a test run.
- Postgres saying "could not write lock file" means the disk filled: prune, then start it again.

## Databases

- **The local `tennis` database keeps every run's Users and Leagues.** From about 250 Users, tests start to time out. To reset it: `docker compose --profile e2e stop api web-e2e web-mock`, then `docker compose exec -T postgres psql -U tennis -d postgres -c 'DROP DATABASE IF EXISTS tennis'`. The API recreates it on start.
- **Drop `tennis_test` after testing a branch with a migration.**
- **Let a `DROP DATABASE` finish.** Cancelling one that hangs leaves the database invalid: run `docker compose restart postgres` (the data is in the volume), then drop it again.

## Playwright

- **Recreate the mock API before a second run:** `docker compose --profile e2e rm -sf mock-api`. It keeps state, and the leftovers look like failures.
- **`personaEmail` returns a new address on every call.** Compute each persona's once and reuse it.

## Out of reach

- **The Terraform registry:** `terraform validate` runs in CI only, and regenerating the lock file takes a runner.
- **`aka.ms`:** the `infra` image can't build here. To format Terraform: `docker compose -f infra/compose.yml run --rm fmt`.

## Git

- The sandbox's global gitignore lists `.sbx`, so stage changes there with `git add -u .sbx`.
- "bad tree object" after a commit is the bind mount lagging: `sync`, wait, retry.
