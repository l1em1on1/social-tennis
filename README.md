# Hits & Giggles

Mobile-first web app for organizing league and social tennis games at a club — Divisional and Knockout leagues, availability-based match scheduling, score agreement, and social sign-ups.

- Domain glossary: [CONTEXT.md](CONTEXT.md) · Decisions: [docs/adr/](docs/adr/) · Spec and tickets: [GitHub issues](https://github.com/l1em1on1/social-tennis/issues)
- Stack: Next.js BFF (`web/`) → ASP.NET Core Web API (`api/`) → Postgres (ADR-0001)

## Prerequisites

**Docker. Nothing else.** No .NET SDK, Node, or npm on the host — every command below runs in a container (ADR-0005). Edit with any editor on the host, and run the commands below from its terminal. Without the .NET SDK on the host, an editor's C# support can't load the projects, so expect syntax highlighting rather than C# IntelliSense. Claude Code works in a [Docker Sandbox](.sbx/README.md), which has the toolchain and language servers.

## Run the stack

```sh
docker compose up --build
```

Postgres, the API, and the web app start together; migrations apply automatically. Open http://localhost:3000.

A new database has no Club. Sign in as `admin@example.com`, which the compose file names as an Admin (`Auth__AdminEmails`, ADR-0003): the sign-in link is printed in the api container's log. Then create the Club on the Admin tab. In production the Admins are the addresses in the `ADMIN_EMAILS` GitHub secret.

## Develop (hot reload)

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

Source is bind-mounted: the API restarts on change (`dotnet watch`), the web app hot-reloads (`next dev`).

### Web only, to look at, against the mock API

```sh
API_URL=http://mock-api:8080 docker compose -f docker-compose.yml -f docker-compose.dev.yml up --no-deps web mock-api
```

The web app runs as always, with the mock API (`web/mock-api/`, ADR-0009) at its `API_URL`. No api or Postgres is needed. The mock serves a fixed club and changes nothing (#234): every screen can be looked at, and anything that saves fails. To click through what the app does, run the whole stack above. The sign-in link is in the mock's log (`docker compose logs mock-api`); sign in as one of the people in `web/mock-api/fixture.ts`, such as `alex.morgan@example.com` (a member with a child), `jo.bennett@example.com` (a League manager), `snapshot-manager@example.com` or `snapshot-admin@example.com`. After changing the mock, add `--build`. Every primitive is shown in Storybook (see Tests).

## Tests

Before a push, run CI's quick checks (lint, types, formatting) on what you've changed:

```sh
scripts/check.sh
```

`--full` adds the tests, the image builds and the scans below. It empties the local `tennis` database, dev data included. The script's header lists the options, and what only GitHub runs.

Integration tests drive the API over HTTP against the real compose Postgres (the project's one testing seam — no mocked repositories):

```sh
docker compose run --rm api-tests
```

Frontend end-to-end tests run Playwright in a container against the production build of the web app: what it does against the real API and Postgres, and how each screen looks against the mock API's fixed data. Accessibility checks (axe) run as part of them; Storybook's, below, cover every component in light and dark:

```sh
scripts/e2e.sh
```

It builds the images first. The HTML report lands in `web/playwright-report/`. Arguments go to Playwright, e.g. `scripts/e2e.sh --project=mock`. A run empties the local `tennis` database first, dev data included, unless it's picked with just `--project=mock` or `--project=logic`, which never read it: `--keep-db` leaves it as it is.

The screens' run (the `mock` project) also leaves DOM snapshots in `web/test-results/chromatic-archives` for visual review in Chromatic (ADR-0009). CI publishes them when the `CHROMATIC_PROJECT_TOKEN` secret is set: on a PR once the owner approves the `chromatic` job (the `chromatic-review` environment), on `main` at once. To publish a local run:

```sh
CHROMATIC_PROJECT_TOKEN=<token> docker compose --profile e2e run --rm --no-deps chromatic
```

Component stories (Storybook, #46) run in their own compose service. The dev server is at http://localhost:6006:

```sh
docker compose --profile storybook up storybook
```

Build them and check every story's accessibility, in light and dark, and drags on the Social list's story:

```sh
docker compose --profile storybook run --rm --no-deps storybook sh -c "npm run build-storybook && npm run test-storybook"
```

To publish the built stories to Chromatic's Storybook project, a second project with its own token:

```sh
CHROMATIC_PROJECT_TOKEN=<storybook project token> docker compose --profile storybook run --rm --no-deps chromatic npx chromatic --storybook-build-dir storybook-static --exit-zero-on-changes
```

## Lint and format

CI runs all of these. For the web app: ESLint (`next build` doesn't lint), Knip for files, exports and dependencies nothing uses, and Prettier's check of the layout. For C#: formatting and style rules (`api/.editorconfig`):

```sh
scripts/check.sh web-lint api-format
```

To apply the fixes rather than check for them:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --no-deps web sh -c \
  "npm ci --no-audit --no-fund --loglevel=error && npm run format"
docker compose run --rm --no-deps api-tests dotnet format
```

The API builds with warnings as errors (`api/Directory.Build.props`), so an analyzer warning fails `api-tests` too.

CI also builds and scans both production images, and fails on a critical vulnerability that has a fix (#114):

```sh
scripts/check.sh api-image web-image
```

To accept a finding that can't be fixed yet, add it to `.trivyignore.yaml` with a reason and a review date (the file explains the format).

## Regenerate the TypeScript API client

The typed client (`web/src/lib/api/schema.d.ts`) is generated from the API's OpenAPI document and **committed**. After changing the API surface:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d api
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm web sh -c "npm ci && npm run api:generate"
```

CI fails when the committed client is out of date. To check without regenerating it: `scripts/check.sh api-client`.

## Add a database migration

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm api \
  sh -c "dotnet tool restore && dotnet restore src/SocialTennis.Api && dotnet dotnet-ef migrations add <Name> --project src/SocialTennis.Api"
```

The restore comes first: `dotnet-ef` reads the project before building it, and the container's `obj/container` may not be restored yet. Migrations apply on API startup — there is no separate `database update` step.

## Reset the database

```sh
docker compose down -v   # removes the pgdata volume; next start recreates and re-migrates
```

**After the migrations are reset to one `InitialCreate`:** a database migrated before then holds the old migrations' history, and the API fails to start on it, because its tables exist already. Run `docker compose down -v` in each checkout and worktree that has a database: each has its own compose project, and so its own `pgdata` volume.

## Run a scheduled job

Scheduled jobs are commands in the API image that run once and exit; in production a Container Apps Job runs each on a cron schedule. Run one by hand against the local database (start the stack first, so migrations are applied):

```sh
docker compose run --rm api job purge-tokens   # deletes used or expired sign-in links and ended sessions
docker compose run --rm api job auto-roll      # closes auto-rolling Stages past their deadline with nothing waiting on the Manager
docker compose run --rm api job purge-inactive-accounts   # deletes accounts with no sign-in for 24 months (#117), forgets Social guests' names after 24 months (#15), and deletes notifications after 30 days
docker compose run --rm api job work-out-ratings   # works out each Club's Rating for each member from every result there (#491)
```

The exit code is 0 when the job finished, 1 when it failed, 2 for an unknown name (the log lists the jobs).

## Hosting (PoC)

The PoC runs on Azure Container Apps with a Neon Postgres database, both scaled to zero when idle (ADR-0019). Terraform in `infra/` creates all of it, run from a toolbox image so nothing is installed on the host.

One-time setup, for the steps only a person can do (accounts, state storage, the two deploy identities):

```sh
bash scripts/setup-hosting.sh
```

After the first deploy, `bash scripts/setup-hosting.sh tighten` swaps in a Neon key for the one project.

**On a setup from before #111,** plan and apply shared one identity with Contributor on the whole subscription. To split them, in this order, with no deploy running:

1. Run `bash scripts/setup-hosting.sh identities`. It creates plan's identity and its role, and gives apply's its scoped roles. It takes nothing away. Then wait about 10 minutes for the roles to apply.
2. Merge the PR that splits them (#111 part 2), then deploy. The plan should show only the images. Before step 1, plan has no identity and fails, with nothing applied.
3. Run `bash scripts/setup-hosting.sh tighten`. It takes back the subscription-wide Contributor and apply's trust from `production-plan`, then asks for the project's Neon key.
4. Deploy again: this checks that apply works inside `social-tennis` alone.

Then, from the repo root:

```sh
docker compose -f infra/compose.yml run --rm infra sh ./init.sh
read -rs NEON_API_KEY && read -rs CLOUDFLARE_API_TOKEN   # paste each; nothing is echoed
NEON_API_KEY="$NEON_API_KEY" CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_TOKEN" \
  docker compose -f infra/compose.yml run --rm infra terraform plan -var image_tag=<commit sha>
```

The two API credentials live only in the `production-plan` and `production` environments' secrets, never in `infra/.env`, so a local plan takes them from your shell for that one command.

The privacy notice's contact address is required (#51): the repository **variable** (not secret) `PRIVACY_CONTACT_EMAIL` (ADR-0024), and `TF_VAR_privacy_contact_email` in `infra/.env` for local plans. The wizard sets both. On a setup from before that, run `gh variable set PRIVACY_CONTACT_EMAIL --body <address>` and add `TF_VAR_privacy_contact_email=<address>` to `infra/.env`. Without it, the plan stops with a message saying so.

**Push notifications** need a signing key, in the `PUSH_SIGNING_KEY` secret of both deploy environments. Without it the app sends none, and everything else works. Make it once, then deploy; nothing prints it:

```sh
key=$(openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 | openssl pkcs8 -topk8 -nocrypt -outform DER | openssl base64 -A)
for env in production-plan production; do printf '%s' "$key" | gh secret set PUSH_SIGNING_KEY --env "$env"; done
unset key
```

A new key stops every device turned on with the old one until its owner turns it on again, so change it only if it leaks. A local plan without it (`TF_VAR_push_signing_key` in the shell) shows push being turned off.

A setup from before #113 also put `NEON_API_KEY`, `CLOUDFLARE_API_TOKEN`, `ALERT_EMAIL` and `ADMIN_EMAILS` in the repository's secrets, where any branch's workflow can read them. Once the environments have them, delete those: `gh secret delete <NAME>` for each. The wizards warn about any that are left.

The Terraform state's storage account accepts only Entra ID sign-in, with blob versioning and 30-day soft delete. The wizard sets that up on a new account; for one created before it did, run once:

```sh
docker compose -f infra/compose.yml run --rm infra sh -c \
  'az storage account update -n "$TFSTATE_STORAGE_ACCOUNT" -g "$TFSTATE_RESOURCE_GROUP" --allow-shared-key-access false &&
   az storage account blob-service-properties update --account-name "$TFSTATE_STORAGE_ACCOUNT" -g "$TFSTATE_RESOURCE_GROUP" \
     --enable-versioning true --enable-delete-retention true --delete-retention-days 30 \
     --enable-container-delete-retention true --container-delete-retention-days 30'
```

Releases normally go through GitHub: a merge to `main` that changes `web/` or `api/` publishes images, and **Actions → deploy → Run workflow** plans, waits for approval, applies, and checks the site. It deploys the newest published images unless you give it a commit SHA; to roll back, give it an earlier published one. A failed apply is tried once more by the workflow; if the run still fails, read the error and run the workflow again: Terraform picks up from what it had changed. Going back past a migration means restoring the database too: [docs/runbooks/restore-database.md](docs/runbooks/restore-database.md).

**To release a reset of the migrations:** production's data goes, and the release starts from an empty database. Merge the reset, wait for its images to publish, then run this instead of the usual deploy. It backs the database up, stops the API, empties the database, has you run the deploy, and checks the result:

```sh
bash scripts/release-fresh-database.sh
```

By hand, `terraform apply` with the same arguments deploys that image tag. `-var web_always_on=true` keeps the web app running, so something always answers, though the first page still waits for the API to wake. `-var api_always_on=true` keeps the API running: with both, only the database still wakes. Either leaves the free grant. `-var long_cooldown=true` is the cheaper half-step: the apps stay up for 30 minutes after the last request instead of 5. All three are tick boxes on the deploy workflow, and apply to that deploy only: the next deploy without them puts the default back.

### The club's domain: address and email

The app is served at `https://hitsandgiggles.co.uk` with a certificate Azure manages, and sign-in links are emailed from that domain through Azure Communication Services (ADR-0019). The domain's DNS is in Cloudflare. Terraform creates the DNS records, the mail resources and the certificate; one more wizard covers what it can't (the Cloudflare token, having Azure verify the domain for email, binding the certificate), between two deploys:

```sh
bash scripts/setup-domain.sh
```

Until that has been run to the end, the app answers only at the address Azure assigns, and the API logs each sign-in email instead of sending it. A tester's link is then read from the log:

```sh
docker compose -f infra/compose.yml run --rm infra \
  az containerapp logs show --name api --resource-group social-tennis --tail 50
```

`www` goes to the same place by a redirect rule, made once in Cloudflare after the deploy that adds its DNS record: Rules → Redirect Rules → the "Redirect from WWW to root" template, with the request URL changed to `http*://www.*` and the target URL to `https://${2}`. As it comes, the template leaves out `http://`.

Locally nothing is ever sent: the API's `Email:Provider` defaults to `Log`, so the link is in `docker compose logs api`, under the address masked: `a***@example.com` for `admin@example.com`. The compose file sets `Email__AllowLogProvider: "true"` for that; anywhere else outside Development, the API refuses to start on `Log` without it (#107).

### Finding an error

Outside Development the API logs one JSON object per line (#115). In the Azure portal, open the Log Analytics workspace `social-tennis-logs` → **Logs** → **Queries** → **Social tennis** → **API errors**: errors and crashes in the API and its scheduled jobs, newest first, with the request path and trace id when the error happened during a request. Logs are kept for 30 days.

### Backups

A job dumps the database every night at 02:30 UTC, and the deploy workflow runs it again before each deploy, which stops if the backup fails (#137). The dumps are kept for 14 days in their own storage account, outside Neon. Neon's own 6 hours of point-in-time history is unaffected. To deploy without the backup, tick **skip_backup** on "Run workflow".

**Once, before the first deploy that creates the job,** on a subscription set up before the wizard registered it: register the managed-identity provider, which the job's identity needs. Without it the apply stops with `MissingSubscriptionRegistration` for `Microsoft.ManagedIdentity`.

```sh
docker compose -f infra/compose.yml run --rm infra sh -c 'sh ./init.sh >/dev/null &&
  az provider register --namespace Microsoft.ManagedIdentity --wait'
```

**Once, after the first deploy that creates the job:** let it write its dumps. The deploy identity can't grant roles, so the owner runs:

```sh
docker compose -f infra/compose.yml run --rm infra sh -c 'sh ./init.sh >/dev/null &&
  az role assignment create --assignee-object-id "$(terraform output -raw backup_principal_id)" \
    --assignee-principal-type ServicePrincipal --role "Storage Blob Data Contributor" \
    --scope "$(terraform output -raw backup_container_id)"'
```

Until then the job runs but fails at the upload, and so does the backup step of a deploy: use **skip_backup** for that deploy.

Restoring, from Neon's history or from a dump: [docs/runbooks/restore-database.md](docs/runbooks/restore-database.md).

## License

GPLv3
