---
status: accepted
---

# The migrations start again from one InitialCreate

By 2026-12-05 the API had 41 EF Core migrations, from `InitialCreate` on 2026-08-08 to `NotificationsOff`. Sixteen of them ran SQL of their own, and every one of those fixed data: it filled a new column for the rows there were, or deleted rows a change left behind (`RemoveSeededClub`, `DivisionSize`, `ClubRoles`, `Substitutes`, `LeagueManagerRoles`, `LevelPerClub` and others). None made a table, index, constraint, function or trigger the model doesn't hold. Fifteen tests ran that SQL on rows made the old way, to check it. Production held nothing worth keeping.

The owner decided on 2026-12-04, on #354: "Reset the EF Core schema to the current state after merging all the PRs … then we will release with fresh db." Production's data goes. The owner said "go" on 2026-12-05.

**Amended (2026-12-13): no restore of a dump from before the reset, from 2026-12-20.** Restoring one meant deploying a commit from before the reset (Decision, "The dumps taken before the release"), and ADR-0028's amendment of 2026-12-13 deploys only images published since attesting began, which none of those commits has. That amendment takes effect once the last of those dumps has expired, on 2026-12-20, and `docs/runbooks/restore-database.md` no longer describes the path.

## Decision

- **One migration, `InitialCreate`, made from the model,** as EF Core's docs reset migrations ("Resetting all migrations", `managing-schemas/migrations/managing.md`): delete the Migrations folder, and a new initial migration "will contain your entire current schema". `Migrations/` holds it, its designer file, the model snapshot, and the `.editorconfig` that marks them generated code. The snapshot came out the same as before, byte for byte, and `dotnet ef migrations has-pending-model-changes` finds nothing.
- **The schema is the model's.** Two empty databases, one migrated with the 41 and one with `InitialCreate`, have the same tables, columns, keys, indexes and checks (#354). Three things differ, all left by the old history and none in the model:
  - **Nine column defaults.** `AddColumn` gave a new `NOT NULL` column a default to fill the rows already there, and the default stayed: `Users.NotificationsOff` and `Roles`, `MagicLinkTokens.Email` and `ClientHash`, `AvailableDays.AnyTime`, `LadderPlaces.Division`, `Socials.CourtIds`, `ScoreChanges.ByUserId` and `Scores.SubmittedByUserId`. They go.
  - **One constraint's name.** Postgres 18 names a `NOT NULL` constraint, and `AvailableDays.AnyTime` kept the one it had as `NotFree`.
  - **The order of columns,** which was the order they were added in.
- **SQL that inserts rows names every `NOT NULL` column.** Two inserts into `Users` had leaned on the `NotificationsOff` default since #362: `UserAccounts.EnsureAsync` and the e2e suite's `admin.spec.ts`. They now say `false`.
- **The migration tests go with the migrations they tested,** with `MigrationDatabase`, their database of their own. A migration that changes data gets a test again, the same way (`docs/architecture.md`, "Testing seam").
- **New migrations as before:** one per model change, made in the container (README).
- **Production is emptied, not deleted.** `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`, as the `tennis` role on Neon's `production` branch, keeps the database, the role, the connection string and Terraform's state as they are. Deleting the database in Neon's console would change what Terraform holds.
- **The release stops the API first:** a backup, then the API's active revision deactivated, then the database emptied, then the deploy, with `skip_backup` (`scripts/release-fresh-database.sh`). The API migrates on start (`Program.cs`), and the order is what keeps the old one from doing it:
  - The old API, started on an empty database, would build the old schema again. The new one, started on the old schema, fails: its tables exist.
  - In single revision mode, Container Apps doesn't deactivate the old revision "until the new revision is ready", and "if an update fails, traffic remains pointed to the old revision" (Azure Container Apps docs, "Revisions"). Ready means provisioned, scaled to the old revision's replica count, and through its startup and readiness probes.
  - So with the old revision still active, one request between the wipe and the new revision being ready (a member, the uptime check, the deploy's own check) starts the old API, which builds the old schema. The new revision then fails, the old one keeps serving, and the deploy's check passes, because `/health` doesn't look at the schema.
  - A deactivated revision runs no replicas ("Deactivation stops all running replicas"), so nothing can start the old API. The deploy's new revision is the first API to meet the empty database.

## Considered options

- **Keep the 41 migrations.** Rejected by the owner. Their data fixes were for rows that won't exist, and their tests had to be kept up with every change to the model.
- **Keep production's data**, by replacing its `__EFMigrationsHistory` rows with the new `InitialCreate`. Rejected by the owner, who chose an empty database. The nine defaults would also have stayed in production and nowhere else.
- **Keep the nine defaults,** by writing them into `InitialCreate` by hand or into the model with `HasDefaultValue`. Rejected: a hand edit is lost at the next reset (EF Core's docs warn about custom migration code), and none of them is a rule the model holds. Each filled rows that existed on the day.
- **Wipe, then deploy at once,** without stopping the API. Rejected for the reason above: until the new revision is ready, the old one is the live one, and anything that starts it rebuilds the old schema.
- **Stop the app with Container Apps' stop operation** (`POST …/containerApps/api/stop`). Not taken: the docs don't say what a deploy does to a stopped app, while a deactivated revision is replaced by the deploy's new one, as single revision mode always does.
- **Deploy first, then wipe.** Rejected: the new revision fails on the old schema, and Azure keeps the old one serving.

## Consequences

- **Every database migrated before the reset** holds the old history, and the new API fails to start on it. In development: `docker compose down -v`, once, in each checkout and worktree (README, "Reset the database").
- **A branch with a migration of its own,** made before the reset, has a designer file and snapshot that follow the old history. Remove its migration, rebase, and add it again.
- **The dumps taken before the release** hold the old schema. The new code can't start on one: restoring it means deploying a commit from before the reset too (`docs/runbooks/restore-database.md`), with `skip_backup` while production is empty, so an empty dump doesn't become the newest. They are deleted after 14 days.
- **The wizard starts no revision once the database is empty.** It can't tell from its own state whether the latest revision is the old API, so after a deploy that made no new revision it shows the latest and stops.
- **This is done once,** before the first release with data worth keeping. From here on a schema change keeps the data, as a migration of its own.
