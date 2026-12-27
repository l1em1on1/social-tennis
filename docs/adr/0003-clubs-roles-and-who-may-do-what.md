---
status: accepted
---

# Clubs, roles and who may do what

The app serves more than one Club, and someone has to be able to act before anyone holds a role. What each role means is in `CONTEXT.md` (Admin, Manager, League manager, Social manager, Coaching manager); this records how roles are held and checked.

## Decision

- **Everything belongs to a Club.** A League and a Social each belong to one Club. A Player belongs to Clubs through memberships, which carry what a Club gives them (Level, Rating).
- **Admin is the User's; every other role is a row for a Club.** Admin is a flag on the User and covers every Club. Club manager, League manager, Social manager and Coaching manager are rows naming a Club, a User and a kind. A League or a Social given to someone is a row too, and counts only while they hold the role in its Club. Coaching isn't given out piece by piece: the role covers all of the Club's.
- **The first Admin comes from configuration** (`Auth:AdminEmails`). Whoever signs in with a listed address is an Admin while it is listed. There is nothing to seed.
- **The app is never left without an Admin.** An Admin by configuration can't be demoted in the app, and the last granted Admin can't be while no address is configured. Changes to who is an Admin take one lock (ADR-0018).
- **One class decides what a manager may do,** `Access/ManagerAccess.cs`. The policies on the routing tables ask it about the id in the route, and so do handlers whose routes are for Players too. It reads roles afresh in each request, so a change counts from the next one.
- **Refused or hidden** (ADR-0017): 403 to someone who can see the thing, 404 to anyone else.
- **The web asks, and never works rights out.** Each response says what its caller may do with it.
- **`ManagerAccessTests` lists every operation with who may call it.** A new operation fails it until it is listed.

## Turned down

- **A role claim per Club in the session.** Every request would load every role to use few, and a change would wait for the next sign-in.
- **League, Social and Coaching managers as Club managers with fewer rights.** Each handler would need a flag. Separate rows keep "runs this League" one question.
- **Seeding an Admin in a migration,** or making the first User to sign in the Admin. The first puts a person's address in the repository; the second gives a public site to whoever arrives first.
- **Postgres row-level security.** It waits until Clubs need isolating from each other in the database. Today's rule is about who may manage, not which rows a query sees.

## Consequences

- Whoever can change the deployment's configuration can make themselves an Admin. They could change the database too.
- Losing every Admin account is fixed by adding an address to the configuration and deploying.
