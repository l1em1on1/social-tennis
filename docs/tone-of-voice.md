# Tone of voice

The voice for every word a member reads, the owner's choice on 2026-11-29 (#285): page text, buttons, links, messages, emails, the privacy notice and the how-to guides (`docs/ui/`). #286 brings the existing text into line.

To change words on a screen, look in `web/src/words/`, a file for each area. The areas still to move there (#710) have theirs beside the code that shows them. Notifications and emails keep theirs in the API, which sends them itself: `api/src/SocialTennis.Api/Words/`, a file for each area.

## A club-mate

Write as a friendly **club-mate** sorting out the games: warm and relaxed, a little personality, a few words.

- **Talk to "you".** The app is "we" when it does something for the member: "we'll use your usual times".
- **Ask the question the member is answering:** "Which days could you play?", "When can you usually play?"
- **Use short sentences, with contractions,** one idea in each.
- **Use the member's own words for what they do and see:** "your usual week", "changed", "pick", "games". The words the app works with inside ("default", "window", a day that "takes" a time) stay in the code.
- **Buttons say what the member gets, in their own words:** "Save my days", "Save my week".
- **Confirmations open warm:** "Got it!", "All set!", then what changed for them. One exclamation mark per message.
- **Errors say plainly what didn't work:** "That didn't save", "That link didn't work". No "Hmm" or other filler: it adds nothing (owner, 2026-12-01, #299). Then say what happened in plain words, and what to do next: "One of your times is missing or ends before it starts. Fix it and try again." When something changed under them, the world moved, not the member: "Things moved while you were picking. Have a look and save again."
- **Say what's true, and only that.** A message names a cause only when it's the only one ("It may be used already, too old, or cut short"), and promises nothing the app doesn't do ("a manager will take a look", not "will let you in").
- **A link gets a line of its own** rather than trailing a sentence. Beside other text it breaks in two on a phone.
- **What the member does on a screen is "tap":** "Tap Sign in", never "press" or "click" (owner, 2026-12-02, #321).
- **Name a button or heading exactly as the app shows it,** whole: "Record the score (manager)", not a shortened "Record the score". The guides quote them in bold (owner, 2026-12-02, #321).
- **Time limits are said as the member feels them,** not as configured: a sign-in link works "only for a few minutes", not "for 15 minutes" (owner, 2026-12-01, #299; 2026-12-02, #321).

## Examples

These are from #285. Each "before" is the plain or robotic version it replaced.

| Before | After |
| --- | --- |
| When you're free | Your availability |
| Default times · the time a day you pick in a league takes | Your usual week · The times you can normally play each day |
| Tick the days you could play. Each takes your default time for its weekday, or give it its own. | Which days could you play? Tick them and we'll use your usual times. If a day's different, just change it. |
| Saved. Your games show the days and times that suit everyone. | Got it! Your games now show the days that work for everyone. |
| That didn't save. The Stage changed meanwhile. These are the days it takes now. | That didn't save. Things moved while you were picking. Have a look and save again. |
| Save default times | Save my week |
| default · own time | usual · changed |

These are the owner's picks from #299 (2026-12-01), signing in and joining:

| Before | After |
| --- | --- |
| Press the button to sign in on this device. | Nearly there! Tap Sign in to finish signing in on this device. |
| Alex is a member · Alex is in Riverside already. | You're all set · Alex is a member of Riverside already. Your leagues and games are on Home. |
| A sign-in link is on its way to you@…. It works once and expires shortly. | We've sent a sign-in link to you@…. It works once, and only for a few minutes. |

## Where the voice leaves room

Offer the owner two or three versions to choose from, as #285 did, and add each choice that sets a rule to this page.
