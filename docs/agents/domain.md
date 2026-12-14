# Domain docs

This repo has one context: `CONTEXT.md` (the glossary) and `docs/adr/` at the root.

- **Before exploring** an area, read `CONTEXT.md` and the ADRs that touch it: `docs/adr/README.md` lists the few there are.
- **Name domain concepts** with `CONTEXT.md`'s terms, in issues, proposals, hypotheses and test names, not the synonyms it lists under _Avoid_. A concept it lacks is a gap: note it for `/domain-modeling`.
- **Flag an ADR conflict** in the output itself: _Contradicts ADR-0016 (…), but worth reopening because…_
- **An ADR is for a crucial architectural decision,** costly to reverse, that the code alone can't explain (`docs/adr/README.md`). A new one is the owner's call: ask first. A feature's rule goes in the code, a domain term or rule in `CONTEXT.md`, and how parts fit in `docs/architecture.md`.
- **When a decision changes, edit its ADR** to say what's true now, in the same PR. No amendment notes, no dates, no "superseded" status: git keeps the history.
