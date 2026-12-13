---
status: accepted
---

# Notifications are raised by features, queued, and delivered by channels

Players and Managers should hear what happened without opening the app (#22). The owner decided on 2026-12-05 to plan notifications as a whole, separately (#360): email, push and in-app as channels, and a queue service to carry them. #22's first PR builds only the seam they plug into, and one event to prove it: a Game's Date agreed.

## Decision

- **Feature code raises a typed notification, and knows nothing else** (`Notifications/Notifier.cs`). One record per kind of event (`Notification`; the first is `GameDateAgreed`), holding the event's facts, never wording or addresses. The feature names the Players it concerns and the User who acted (`NotificationAudience`). It doesn't know the channel, the provider, the switches, or whether anything is sent.
- **A feature raises it after its transaction commits,** so nobody hears of a change that was rolled back. `Raise` returns at once and never throws: a notification can't fail or slow the action.
- **Notifications go to Users,** the accounts, not Players. The dispatcher turns the audience's Players into the Users who hold them, each once: a parent holding two Players in one Game gets one email. A Former player, held by nobody, is told nothing, and **the User who acted is never told**, even about another Player they hold.
- **A queue carries it** (`INotificationQueue`). The first implementation (`InProcessNotificationQueue`) is a bounded queue in the API's memory, read by a background service that delivers one notification at a time, in a scope of its own, after the request has answered. A failure is logged and goes no further. On a graceful stop it delivers what is left, within the host's shutdown timeout.
- **One dispatcher decides who hears and what they're told** (`NotificationDispatcher`), as each notification is delivered: the global switch, then the recipients, then the message, written once, then each channel in turn. A channel that fails is logged, and the others still go.
- **One composer per kind writes what it says** (`INotificationComposer`, through `NotificationComposer<T>`): a `NotificationMessage`, the same for every channel. It has a title, a few short lines of plain text, a link into the web app as a path (`/games/{id}`), and any files; no HTML, and no wording for one channel. The dispatcher picks the composer by the notification's type, never by a `switch`. A kind with no composer is logged as an error and sends nothing, and a unit test checks every kind has exactly one. `GameDateAgreedComposer` reads the Game and attaches its calendar file, the same file "Add to calendar" gives (`GameCalendarFile`, matching `web/src/lib/calendar.ts`). A new kind is a record, its composer, and a line in `AddNotifications`; no channel changes.
- **Channels render the message, and know no kinds** (`INotificationChannel`). Email is the only one: `EmailChannel` renders it with the email template (title as subject and heading, lines as paragraphs, link as the button, files attached) and sends one email to each User through `IEmailSender` (#19, ADR-0020). A push or in-app channel is a new class and a line in `AddNotifications`, nothing else, and leaves out the files.
- **One template for every email** (`Email/EmailTemplate.cs`), the sign-in email included: a heading, a few short paragraphs, one button, and a footer. The footer always links the privacy notice, and for notifications where to turn them off on Profiles. It's the only place with HTML or styles (the button's, nothing more), and it encodes every value. In plain text each link sits on a line of its own; in HTML the button's address is printed beneath it, for a mail client that shows no button.
- **Two switches.** `Notifications:Enabled` in configuration (on by default) turns everything off, without a code change. Each User has their own (`Users.NotificationsOff`, so every User is on until they say otherwise), set on Profiles through `GET` and `PUT /notifications/preference`. Both are read at delivery, so turning one off stops what is still queued too. Sign-in links aren't notifications: they're sent at once, as before, whatever the switches say.
- **Emails link to the web app** at the sign-in link's site (`Auth:VerifyUrlBase`), so there's no second address to keep in step.
- **A Game's Date agreed** is raised by `PUT /games/{gameId}/date` when a Date is set or moved (a new Date or start time), for the Game's other Players: who plays it, Substitutes included (#11), not the Player who set it. Clearing a Date, saving it unchanged, or changing only the Court raises nothing.

**Amended (2026-12-13): only Players still in the Club hear of it.** The audience names the Club it happened in too (`NotificationAudience.ClubId`), and the dispatcher tells a User only for a Player who is in that Club as it's delivered. A Player removed from the Club, or who left, sees none of its League's pages (#484), so they hear nothing of its Games either.

## What this accepts, until #360

- **Nothing survives a restart.** A notification queued when the app crashes or is stopped abruptly is lost. #360's queue service keeps them (an outbox written in the action's transaction, or a queue in Azure).
- **No retries, and no pacing.** One send per User, once. Azure's email limit (30 a minute and 100 an hour by default, shared with sign-in links) isn't respected by design: one Game's notification is at most three emails, but an event for a whole League would go over it.
- **Jobs raise nothing yet.** A scheduled job (ADR-0019) starts no hosted service, so a notification it raised would never be delivered. The first job-raised event needs #360's queue.
- **Raising after the commit isn't atomic** with the action: a crash between the two loses the notification. An outbox written in the same transaction fixes that; the interface feature code calls stays the same.

## Considered options

- **Sending inline, after the commit, in the request.** Rejected: an email provider taking seconds (or a retry) would slow the action, and the spec says it mustn't.
- **`Response.OnCompleted`**, after the response is sent. Rejected: it still holds the connection, needs a request, so a job couldn't use it, and runs as the request's scope is being torn down.
- **A Postgres outbox now.** Left for #360 to decide against Azure's queues, with retries, pacing and the cost of waking a scaled-to-zero app. The queue interface is where it goes.
- **Storing "on", true by default.** Rejected: a `bool` starts false in C#, so every place that makes a User would have to start it at true, and a database default of true needs EF Core's sentinel for it (EF 8's "Database defaults for booleans"). Storing "off", false by default, needs neither, and the migration gives every existing User "on".
- **Per-channel or per-event preferences.** For #360. One switch per User for now, as the ticket asked.
- **Each channel writing each kind its own way** (this PR's first version: `EmailChannel` switched on the kind, and `GameDateAgreedEmail` wrote the email's HTML). Rejected in the owner's review: every channel would grow a case for every kind, and every email its own HTML. See below.

## The owner's review (2026-12-05)

On #362, the owner asked for two changes, and this ADR records the result above:

- On `EmailChannel`'s switch on the kind: "This doesn't feel like it should belong here, the notification channels should be more abstract." So channels now take a `NotificationMessage` and know no kinds, and one composer per kind writes the message.
- On `GameDateAgreedEmail`: "This seems messy and is not scalable, we need to have a single template to use across emails. also keep the emails simple". So every email, the sign-in email included, now goes through `EmailTemplate`. The Game's email is a title, four short lines, "See the game" and the calendar file; the line "To put it in your calendar, open the file attached." was dropped, since it isn't true of every channel and the attachment speaks for itself.
