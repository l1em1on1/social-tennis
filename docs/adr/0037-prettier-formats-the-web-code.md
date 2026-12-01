---
status: accepted
---

# Prettier formats the web code

The web code (`web/`: TypeScript, TSX, CSS) had no formatter (#287). Quotes, semicolons and indents matched by habit, but line length and where lines wrapped didn't: some lines ran past 130 characters, and similar code elsewhere was wrapped at 80. The API's C# has `dotnet format`, and Terraform has `terraform fmt`; both are checked in CI.

## Decision

- **Prettier formats everything in `web/`** it understands: TypeScript, TSX, JavaScript, CSS, JSON and Markdown. `web/prettier.config.mjs` holds its settings and `web/.prettierignore` what it leaves alone: the generated client (`src/lib/api/schema.d.ts`, compared byte for byte by CI's drift check), `next-env.d.ts`, the lock file and build and test output.
- **Lines are 140 wide.** It was the width that changed the fewest lines of the code as it stood (Prettier 3.10.1 on 2026-12-01): 1,532 lines at 140, against 1,540 at 150, 1,764 at 160, 1,898 at 130, 2,661 at 120 and 6,004 at 100. Everything else is Prettier's default, which the code already followed.
- **Tailwind classes are sorted** by `prettier-plugin-tailwindcss`, from the app's Tailwind v4 stylesheet (`tailwindStylesheet`), in class attributes and in `cx(...)`.
- **ESLint keeps checking code, not layout.** `eslint-config-prettier/flat` comes last in `eslint.config.mjs`, so no ESLint rule disagrees with Prettier. Its checker found none in `eslint-config-next`.
- **It runs in compose** (ADR-0005): `npm run format` fixes and `npm run format:check` checks, in the `web` service. CI runs the check in the lint job, after ESLint. The job keeps its name, `lint (eslint)`, because branch protection requires that check by name.
- **The code was formatted once,** in a commit with nothing else in it. After the squash merge, `.git-blame-ignore-revs` lists the merge commit on `main`, so `git blame` skips it.
- **Agents format before they commit** (`CLAUDE.md`), and CI catches what they miss.

## Considered options

- **Biome**, which formats and lints in one tool. Rejected: its Tailwind class sorting (`useTailwindSortedClasses`) is still a nursery rule, "not yet stable and may change" (Biome's docs, 2026-12-01). The app's lint rules come from `eslint-config-next`, which Biome doesn't replace, so we'd run ESLint anyway.
- **Width 80, Prettier's default.** Rejected: it would have changed 141 of the 154 TypeScript files, and wrapped much of the JSX, which the code keeps on one line.
- **Format on save in the editor.** Not set up: the host has no `node_modules` (ADR-0005; they live in a compose volume), so an editor's Prettier would run without the Tailwind plugin and sort nothing. Run `npm run format` in compose instead.
- **Markdown and YAML outside `web/`** (`docs/`, ADRs, workflows). Left out: formatting would realign every table in the docs for no reader's gain, and the compose `web` service sees only `web/`.

## Consequences

- A branch from before the reformat conflicts with it wherever it touched the same lines. To rebase one: take the branch's side of each conflict, then run `npm run format` and commit.
- A new Prettier or plugin version can change the layout. Dependabot's PR then fails `format:check`; running `npm run format` on it fixes it.
