# Running the stack in the sandbox

What goes wrong with compose and the network in the Docker Sandbox, and the way round it.

## Docker's disk

It's small (`df -h /var/lib/docker`), and other sessions share it.

- Run `docker system df` before every image build.
- **At most two agents build at once,** and one of them keeps a full stack up.
- **Build images one at a time,** with `docker builder prune -f` between (`-af` when alone on the machine). `scripts/e2e.sh` does.
- **For space, remove your own worktree's volumes and images.** The base images (`dotnet/sdk`, `playwright`, `node`, `postgres`) are everyone's, and while anyone else builds so are `docker builder prune -a` and `docker system prune`.
- **Finish with** `docker compose --profile e2e down -v --rmi local`. Without the profile, the e2e containers stay up and hold their images' layers.
- **A failed build leaves the old images running,** so check the build passed before believing a test run. `scripts/e2e.sh` stops there.
- Postgres saying "could not write lock file" means the disk filled: prune, then start it again.

## Databases

- In an agent sandbox, a reset requires a hook-created worktree with its own matching `.env` and Compose project. Clear inherited Compose overrides and reopen the worktree with the create hook if its assignment is missing. Run only one reset at a time in each worktree. `--keep-db` skips the reset check and tests can still write. Run the simulated checks with `docker compose run --rm --no-deps -v "$PWD:/project:ro" -w /project api-tests bash scripts/test-e2e-reset.sh`.
- **`scripts/e2e.sh` empties the local `tennis` database before a run,** dev data included. Only a run picked with just `--project=mock` or `--project=logic`, written exactly so, skips that: neither reads it. Kept, it holds every run's Users and Leagues, and from about 250 Users tests start to time out. `--keep-db` keeps it, to look at what a run left or to keep dev data. A Playwright run started by hand (`docker compose --profile e2e run --rm e2e`) keeps it too. To empty it by hand: `docker compose --profile e2e stop api web-e2e web-mock`, then `docker compose exec -T postgres psql -U tennis -d postgres -c 'DROP DATABASE IF EXISTS tennis'`. The API recreates it on start.
- **Drop `tennis_test` after testing a branch with a migration,** and the databases beside it, such as `tennis_test_jobs`.
- **Let a `DROP DATABASE` finish.** Cancelling one that hangs leaves the database invalid: run `docker compose restart postgres` (the data is in the volume), then drop it again.

## Playwright

- **Run it with `scripts/e2e.sh`,** which builds the images and starts the stack. Arguments go to Playwright, but for `--keep-db` ("Databases").
- **`personaEmail` returns a new address on every call.** Compute each persona's once and reuse it.

## Out of reach

- **The Terraform registry:** `terraform validate` runs in CI only, and regenerating the lock file takes a runner.
- **`aka.ms`:** the `infra` image can't build here. To format Terraform: `docker compose -f infra/compose.yml run --rm fmt`.

## Git

- The sandbox's global gitignore lists `.sbx`, so stage changes there with `git add -u .sbx`.
- "bad tree object" after a commit is the bind mount lagging: `sync`, wait, retry.
