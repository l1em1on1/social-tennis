---
name: answer-questions
description: Outstanding questions and decisions for the user, from this session, memory, and open issues and PRs, put to them in the interactive form (AskUserQuestion, or the agent's own). Use when the user asks what's waiting on them, or to answer questions or make decisions.
---

# Answer questions

Sweep for everything waiting on the user, then put it to them in the interactive form: `AskUserQuestion` in Claude Code, up to four questions a call. An agent without one asks in chat, numbered, the same way. Every question carries your recommendation.

## 1. Sweep

Read every source:

- **This session:** questions you raised that haven't been answered, and decisions you've been holding.
- **Memory:** `MEMORY.md` and the notes it points to, for pending decisions and open questions.
- **#120, the owner action list:** "To answer or decide", and the "To do" items that ask for answers.
- **Open issues:** sections such as "Open questions", "Still open" or "To discuss". A `needs-triage` issue with none of these is one question: which triage role it takes (`docs/agents/triage-labels.md`). A `needs-info` issue waits on its reporter: its questions are the owner's when the owner reported it, or an agent did for them; for anyone else's, the one question is whether to chase the reporter, or, once they've replied since the last ask, whether to re-triage it with the reply (`/triage`, back to `needs-triage`).
- **Open PRs:** "Choices to check".

`gh issue list --state open --limit 200 --json number,title,labels,body,comments,author` and `gh pr list --state open --limit 200 --json number,title,body,comments,reviews` read the tracker in two calls. A PR's line comments come apart: `gh api repos/{owner}/{repo}/pulls/<n>/comments`.

**Already answered** means an answer in the item's comments, a PR's reviews or line comments, or this session. A chase is answered until the reporter replies to its ask. Record it where it's missing (step 4), and leave it out of the form.

Facts are yours: look them up. A question that hangs off another still open waits for a later round.

**Cost each option as things stand now** before recommending it: work already built, PRs stacked on it (`gh pr list --base <its branch>`), decisions it reverses. A missed cost is a wrong premise (step 3).

Done when every source is read, and each question is in a round or already answered. With nothing outstanding, say so in one line.

## 2. Write

Each question stands alone in the dialog:

- It names its source (#n, memory, this session), what it decides, and the context to decide it.
- Options are mutually exclusive. The recommended one comes first. Each description says what happens if it's picked, its cost included.
- `multiSelect` is for choices that combine.
- **A source with more than four questions,** each with a recommendation: first ask whether to take all its recommendations, or go through them.

Done when every question reads true to someone who hasn't seen the chat.

## 3. Ask in rounds

- Open with one line in chat: how many questions, from which sources.
- Order the rounds by consequence: what blocks work first (a stack's merge, a ticket's start), then the rest. Group a call by source.
- Send the next call once the answers are back, so a round can hang off the one before.
- **Wrong premise:** when an answer rests on something you got wrong (a missed cost, a misstated fact), say so in chat and ask that question again before recording anything.

## 4. Record

Write each answer where its question lives, through `gh` as `docs/agents/issue-tracker.md` says:

- **A ticket:** a "Decided (owner, <date>)" section in its body, the question gone from its open list. Its label moves as `/triage` moves it (`.agents/skills/triage/SKILL.md`, "Apply the outcome"): to the role the owner picked, when that was the question; an answered `needs-info` back to `needs-triage`; into `ready-for-agent` with its agent brief, or once the owner has said whether to write one.
- **A chase:** the reporter's open questions in a comment that @-mentions them, as `/triage`'s needs-info notes are. The issue keeps `needs-info`.
- **A PR's "Choices to check":** a comment listing each choice and its answer.
- **#120:** its item updated. Once it's settled, write the decision on the ticket or PR it's about, then remove the item: #120 keeps no list of what's done.
- **A memory:** the note updated, or deleted once settled.
- **This session:** act on it.

Mark the answers you inferred rather than asked, at the source and in your report.

Done when each answer is at its source and #120 matches.
