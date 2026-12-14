---
status: accepted
---

# Concurrency: advisory locks and row versions

Two people can act on the same thing at once: two Players correcting one Score, two Admins demoting each other, a Stage closing as a Score goes in. Some rules span several rows, so no unique index or single-row check can hold them.

## Decision

- **A rule that spans rows is held by a Postgres advisory lock,** taken in the write's transaction and released when it ends. Each lock is on one thing: a League's entry, a League's results, a Social, an email address, the Admin role.
- **Every lock is listed in `Data/AdvisoryLocks.cs`.** The class that takes one says what it protects.
- **Locks taken together go in one order,** which that file gives, so none can deadlock against another. Several of one kind go by id.
- **A lock's number is never changed or reused.** During a release, the version before may still hold it.
- **A record two people edit carries a row version.** A Score's read returns it, an edit sends back the one it was based on, and a stale edit is refused with a 409 (ADR-0017). The version is Postgres's own (`xmin`), so there is no column to keep.
- **A stale edit is refused, never merged.** The web reopens the form with the Score as it is now, and says what happened.

## Turned down

- **Last write wins.** The edit history would show a change from a value its author never saw.
- **Merging two edits.** A Score is a few numbers that only make sense together.
- **A lock held while a form is open.** Phones lose signal, and an abandoned lock needs a timeout and a way to break it.

## Consequences

- A new rule across rows takes an existing lock, or adds one at the end of the list with its place in the order.
- A row version is added to another record when the collision is real. Append-only records don't need one.
- Deleting a User takes most of the locks, in the order (`Accounts/AccountDeletion.cs`).
