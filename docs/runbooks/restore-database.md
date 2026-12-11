# Restore the database

Two ways back, depending on when the damage happened:

| When | Use | Keeps |
|---|---|---|
| Within the last 6 hours | **Neon's point-in-time restore** | Every change up to the moment you pick |
| Older than that, or Neon itself is the problem | **A dump** from the backup storage (#137) | The database as it was at the dump: nightly at 02:30 UTC, and before each deploy |

**Rolling back a release** needs no restore unless it had a migration: the API only migrates up, so the version before can't be trusted to run on the newer schema. Then restore the database as it was before that release's deploy (A, or B with the dump the deploy took), and deploy the version before as you switch over. What members saved since the deploy is lost, so a fix in a new release is usually the better way.

Either way, **restore into a new Neon branch first**, check it, and only then point the app at it. Never restore over the production branch in place: if the restore is wrong, there is nothing left to go back to.

Commands below run in the infra toolbox, signed in to Azure, unless they say otherwise: `docker compose -f infra/compose.yml run --rm infra sh`, then `sh ./init.sh` so `terraform output` can read the state.

## A. Neon point-in-time restore (last 6 hours)

1. Neon console → the project → **Branches** → **Create branch**. Parent: `production`. Choose **Past data**, and set the time just before the damage.
2. Connect to the new branch (its connection string is on the branch's page) and check the data is right: see "Check the restored data" below.
3. Point the app at it: see "Switch the app over" below.

## B. Restore from a dump

### 1. Find and download the dump

Dumps are in the storage account named by `terraform output -raw backup_storage_account`, container `backups`, under `dumps/`, named by their UTC time, for example `dumps/2026-11-16T0230Z.dump`. They are kept for 14 days. A deleted one can be recovered for 7 days after that from the portal (container → **Show deleted blobs**).

The account accepts Entra ID sign-in only. Owner and Contributor roles don't include reading blobs, so first grant yourself read access, once:

```sh
az role assignment create --assignee "$(az ad signed-in-user show --query id -o tsv)" \
  --role "Storage Blob Data Reader" --scope "$(terraform output -raw backup_container_id)"
```

Role assignments take a minute or two to apply. Meanwhile, outside the toolbox, from the repo's root on your machine, make the folder the dump goes in: `mkdir -p infra/.restore-drill`. Made there rather than in the toolbox, which runs as root, it stays yours: you can delete the dump afterwards, and the drill script can write in it later. Then, in the toolbox, list the dumps and download one:

```sh
ACCOUNT="$(terraform output -raw backup_storage_account)"
az storage blob list --auth-mode login --account-name "$ACCOUNT" --container-name backups \
  --prefix dumps/ --query "[].{name:name, size:properties.contentLength}" -o table
az storage blob download --auth-mode login --account-name "$ACCOUNT" --container-name backups \
  --name dumps/<name>.dump --file /infra/.restore-drill/restore.dump
```

The toolbox mounts the repo's `infra/` at `/infra`, so the dump lands in `infra/.restore-drill/` on your machine, which is gitignored. It holds every member's data: delete it once you're done.

### 2. Make an empty Neon branch to restore into

Neon console → **Branches** → **Create branch**, parent `production`, current data. Then empty it, because `pg_restore` puts the schema back as well. On the new branch, in the Neon SQL editor:

```sql
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
```

### 3. Restore

Use the new branch's **direct** (not pooled) connection string as a URI, with `sslmode=verify-full&sslrootcert=system`. From the repo's `infra/.restore-drill/` folder, on a machine with Docker:

```sh
docker run --rm -i \
  -e PGURI="postgresql://<user>:<password>@<branch host>/tennis?sslmode=verify-full&sslrootcert=system" \
  postgres:18-alpine sh -c 'cat > /tmp/restore.dump && pg_restore --no-owner --no-privileges --exit-on-error --dbname="$PGURI" /tmp/restore.dump' \
  < restore.dump
```

The dump goes in on stdin, and the container writes it to its own disk before restoring it. A folder mounted with `-v` showed up empty inside the container on the owner's machine (2026-12-02, #325), and this way doesn't need one.

`--no-owner --no-privileges`: the dump was taken that way, and the branch's role owns what it restores. A restore of the whole database includes `__EFMigrationsHistory`, so the API sees the schema as already migrated and changes nothing on startup.

To restore a single table instead, for example rows deleted by mistake, add `--data-only --table='"Players"'`, and restore into a scratch branch you then copy the rows from.

### 4. Check the restored data

Before switching anything, on the restored branch:

```sql
SELECT (SELECT count(*) FROM "Users") AS users,
       (SELECT count(*) FROM "Players") AS players,
       (SELECT count(*) FROM "Clubs") AS clubs,
       (SELECT max("MigrationId") FROM "__EFMigrationsHistory") AS latest_migration;
```

The counts should be what you expect for the dump's time. The latest migration must not be newer than the one in the code you'll run. If it is, deploy that code first.

**A dump from before the migrations' reset** (#354, ADR-0041) holds the old migrations' history, the latest `20261205144852_NotificationsOff`, and no `InitialCreate` of the new code's. The code from #354 on can't start on it: it would create its tables again, and fail. To switch to such a dump, deploy a commit from before #354 too. If production holds no data then (a release on the empty database that failed, `scripts/release-fresh-database.sh` stage 9), tick **skip_backup** on that deploy: its backup would dump that database, and that dump would be the newest, the one this runbook picks first. To keep only its rows, copy them into the new schema instead ("Copy rows back", below). The dumps are kept for 14 days, so the last of them is gone two weeks after the release.

## Switch the app over

The app's connection string comes from Terraform (`modules/database`), which always points at the `production` branch. Two ways to switch:

- **Make the restored branch the production branch.** Neon console → the restored branch → **Set as default**, then rename branches so the restored one is `production`. Run a deploy with no other change, so Terraform reads the branch's endpoint again, then check the site.
- **Copy rows back.** For a partial loss, copy the missing rows from the restored branch into `production` with `INSERT … SELECT` over a `dblink` or `postgres_fdw` connection, or `pg_dump --data-only --table=…` from the branch and `pg_restore` into production.

Afterwards, remove your own reader role on the backup container if you no longer need it, and delete scratch branches. Neon's free plan allows only a few.

## Drill

#52's restore drill is this runbook, end to end, into a scratch branch: one point-in-time restore and one dump restore, each checked as in step 4, and the time each took noted here.

- **For the dump restore (B),** run `bash scripts/restore-drill.sh` on a machine with Docker. It walks you through every step and runs every command itself, emptying the branch included. You only create the branch and copy its address. It refuses production's address, read from Terraform's state, before it changes anything. It checks the result and times each step, then prints a row for the table below.
- **The point-in-time restore (A)** is two clicks in the Neon console: time it by hand.

| Date | Kind | Time taken | Notes |
|---|---|---|---|
| 2026-12-02 | Dump (B): `dumps/2026-12-02T0230Z.dump` | 2m 45s | Finding it 0m 07s, downloading 0m 04s, the empty branch 0m 14s, restoring 0m 05s, checking 0m 31s. 4 Users, 4 Players, 1 Clubs, 1 Leagues, 0 Games; latest migration `20261130193824_Substitutes`. The counts looked right; the dump file was deleted. Run by the owner, with #325's fixes to stages 3 and 6. |
| 2026-12-02 | Point in time (A): a new branch of `production` with past data, from within the last 6 hours | About 1m | Timed by hand, from Create branch to the check in step 4. The counts looked right: nothing had changed since the dump, as the app isn't in use yet. |
