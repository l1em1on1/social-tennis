# Domain docs

This repo has one context: `CONTEXT.md` (the glossary) and `docs/adr/` at the root.

- **Before exploring** an area, read `CONTEXT.md` and the ADRs that touch it: `docs/adr/README.md` lists them by area.
- **Name domain concepts** with `CONTEXT.md`'s terms, in issues, proposals, hypotheses and test names, not the synonyms it lists under _Avoid_. A concept it lacks is a gap: note it for `/domain-modeling`.
- **Flag an ADR conflict** in the output itself: _Contradicts ADR-0007 (…), but worth reopening because…_
- **After writing an ADR,** add its line to `docs/adr/README.md`. If it replaces part of an older one, say so in the older one's status (`accepted, superseded in part by ADR-NNNN`) and on its line.
