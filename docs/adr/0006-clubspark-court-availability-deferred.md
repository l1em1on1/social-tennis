---
status: accepted, superseded in part by ADR-0039
---

# Court availability via ClubSpark API deferred to a later phase

> **Superseded in part (2026-12-05) by ADR-0039.** For Socials, a Club lists its courts (a number, a surface, lights, disabled or not), and a Social and each of its weeks pick theirs. The court count and per-Game court labels below are gone. "No Court entity" still holds for League Games: their court is a free-text note the players may set. Booking and availability are still deferred.

`features.md`'s "show court availability" (referencing the ITF ClubSpark docs) is a real external API integration, not a v1 requirement.

**Amended (2026-08-08) — no manual court entry either.** The original fallback ("v1 substitutes manual court entry by the league manager") is dropped: for League Games, courts are arranged by the players themselves outside the app and are irrelevant to the system — the Game carries only its agreed Date plus an optional free-text court note (e.g. "6 - astro") the players may set for their own reference. For Socials, the Manager sets a court *count* (capacity) and per-Game court labels, both purely informational so players know where to go. There is no Court entity anywhere in v1; one would earn its place only when a real booking integration arrives (below).

**Investigated**: the referenced ITF ClubSpark docs (`stg-itf-docs.clubspark.io/api-docs/`) are actually the ITF World Tennis Number (WTN) rankings/GraphQL API — players, rankings, match-ups — not court booking or availability at all, and they list no public registration process. A genuinely public, unauthenticated feed does exist (`api.clubspark.uk/odi/public/courses`, OpenActive-compliant, documented at `github.com/LawnTennisAssociation/opendata`), but it covers programmed *courses* at a venue, not general ad-hoc court-booking availability. So the original doc's reference doesn't actually support this feature as described — whatever real court-availability integration exists (if any) has not been identified yet. Revisit by looking specifically for a club-level booking-system API (e.g. the club's own court-booking software) rather than assuming ClubSpark/ITF covers it, alongside ADR-0004's login-with-ClubSpark investigation since both touch the same vendor relationship.
