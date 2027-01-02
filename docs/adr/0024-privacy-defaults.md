---
status: accepted
---

# Privacy defaults

The app holds members' email addresses and their Players' names, gender, Level and Rating, including Players a parent holds for a child, and the names in a Club's results from before it used the app. It starts with the usual, minimal setup for a small UK club app. The notice members read is `web/src/app/privacy/page.tsx`: it lists what is held, who sees it and for how long, and it is the source for those.

## Decision

- **Lawful basis: legitimate interests,** to run the leagues and socials members take part in. No consent banner, because nothing optional is collected.
- **Only strictly necessary cookies.** No analytics and no tracking.
- **Children don't sign in.** A child's Player is held by a parent's login, with no email of its own.
- **Members see names and results, never a member's email address.** They see each other's Levels where they pick whom to challenge, so that a game can be an even one. A Private Challenge reaches nobody but its Players, managers and Admins included: not even how many there are. Email addresses reach Admins, a Club's own managers, and a League's managers for its Players. Each role sees the least it needs to do its job. The exception is a coach's contact email, which the Club lists so that its members can write to them.
- **A Rating is profiling, so the notice says how it is worked out** and that a member may object. Members don't see a Club's Ratings in the app, their own included, but can ask for theirs. A Social's own rating (CONTEXT.md, Social rating) starts from the Level, so members don't see it either, unless the Social's managers choose to show it: then everyone who sees the Social's lists sees it.
- **Deletion keeps other people's results.** An Admin deletes an account on request. The User, their sessions and their memberships go, and their Players stay only where they played, as "Former player" (`Accounts/AccountDeletion.cs`).
- **Retention is automatic.** A scheduled job deletes, the same way, an account not signed in to for 24 months, forgets a guest's name after as long, and deletes a notification kept in the app, and a week of coaching with its replies, after 30 days. A Challenge goes 30 days after it ends, or after its date; one with an approved score stays, as a League's results do. An account never signed in to stays: a manager may add a member and record their scores without them ever signing in.
- **What identifies a sign-in request is kept as a hash,** and goes with its link in the nightly purge.
- **The controller's name and contact address come from configuration,** and a production deploy fails without the address.
- **The notice is public,** linked from the login page, the app's shell and every email.

## Turned down

- **Consent as the basis.** Running the leagues members joined is the purpose.
- **A self-service delete button.** Requests are rare at a club, and an Admin handling them keeps a person in the loop.
- **Promising to stop on an objection.** Nothing can yet leave one member out of the nightly Rating run, so the notice says a request is weighed and answered.

## Consequences

- A change to what the app stores, who sees it, who it is shared with or how long it is kept changes the notice in the same pull request.
- A new outside provider is named in the notice, beside the ones that host the app, hold its database and carry its email.
- Backups keep deleted data until they expire, and the notice says for how long.
