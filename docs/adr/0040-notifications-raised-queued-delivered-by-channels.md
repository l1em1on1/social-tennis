---
status: accepted
---

# Notifications: raised, queued, delivered by channels

Members should hear what happened without opening the app. More kinds of event and more channels (push, in-app) will come, and a feature shouldn't change for either. The parts, and the file each lives in, are in `docs/architecture.md`, "Notifications".

## Decision

- **A feature raises a typed notification and knows nothing else:** the event's facts, the Players it concerns (or that it's for those who run the Club, or the Social), their Club, and the User who acted. Not the wording, the channel, the switches, or whether anything is sent.
- **Raised after the commit, and never failing the action.** Nobody hears of a change that was rolled back, and raising returns at once and never throws.
- **A queue carries it,** and a background service delivers it after the request has answered.
- **Who hears is decided at delivery, in one place.** Notifications go to Users, each once however many Players they hold, only for Players still in the Club, and not to the User who acted, unless they acted as a manager and turned that on, to hear what their players do. What waits on those who run a Club goes to its managers and every Admin instead, whether or not they hold a Player there: they answer for it either way. What waits on those who run a Social goes to its Club's managers and the Social managers given it, not to every Admin. The switches (the deployment's, each User's, and each User's for a group of kinds) are read then, so turning one off stops what is queued too.
- **Every kind is in one group, and a User may turn a group off,** on every channel, the app's own list included. A switch for each kind, or for each channel, would be a long page of settings for a club app. Which Socials a member hears from is a choice of its own, not a switch: news that a week opened goes to the Players who follow the Social, picked as it's raised, as those on a list are (`CONTEXT.md`, Follow).
- **Configuration selects channels for each kind.** Only explicitly enabled, registered channels can deliver. User preferences can narrow the selection. A missing or failed channel never enables email as a fallback.
- **One composer per kind writes the message; channels render any message.** The shared `NotificationMessage` has no wording for one channel. A new kind changes no channel, and a new channel changes no kind.
- **A push names nobody.** A lock screen is read by whoever's near the phone, so a composer writes one line for it that says what happened, with no name, place, date or time.
- **Every email uses one template,** the sign-in email included.
- **A sign-in link is not a notification.** It is sent at once, whatever the switches say.

## Turned down

- **Sending in the request.** A slow provider would slow the action.
- **Each channel writing each kind its own way.** Every channel would grow a case for every kind, and every email its own HTML.
- **Storing "notifications on".** A User's switch is stored as "off", so a new User needs no default set anywhere.
- **A durable queue now.** It is to be chosen with the other channels, weighing retries, pacing and the cost of waking a scaled-to-zero app. The queue's interface is where it goes.

## Consequences

Until a durable queue replaces the in-memory one:

- **A restart loses what is queued,** and a crash between the commit and the raise loses that notification.
- **No retries and no pacing,** so an event for a whole League could pass the email provider's limits.
- **A scheduled job's are delivered once it's done,** all together: it starts no background service (ADR-0019), so the queue is emptied before the job exits.
