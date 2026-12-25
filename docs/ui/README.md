# How-to guides

Published at <https://l1em1on1.github.io/social-tennis/> whenever this folder changes on `main` (`.github/workflows/pages.yml`). Static files, no build.

## How-to guides

For the people who use the app (#251). [`index.html`](index.html) lists them in reading order: "Start here" first ([Get started](start.html), [Your children](start-children.html), [The app on your phone](start-phone.html), [Notifications](start-notifications.html)), then "Playing" ([Socials](play-socials.html), [Play in a league](play-league.html), [Subs and leaving](play-league-more.html)), then "Running a league" ([Set up a league](run-league.html), [Run a Stage](run-league-stage.html), [When someone leaves](run-league-leaving.html)), then "Running a social" ([Set up a social](run-social.html), [Get a week ready](run-social-week.html), [The draw and scores](run-social-draw.html)), then "Running the club" ([Who's in the club](run-club.html), [Helpers and courts](run-club-helpers.html)). Each reads as a page, and presents one step at a time: the button at the top, or `?present` in the address (`play-league.html?present#score` starts at a step). Arrow keys, the buttons or a swipe move; Escape leaves.

- **Pages are short** (#653): one thing each, at most eight steps, a sentence or two a step, the usual way only. A rare case is a short question at the foot. Each ends with a link to the next.
- **Addresses stay:** the guides' links are in chats and emails, so a page or step that moves leaves its address leading to the new place, as the old guides for [members](guide-member.html), [League managers](guide-league-manager.html), [Social managers](guide-social-manager.html) and [Club managers](guide-club-manager.html) do.
- **Words:** edit the HTML, in the app's voice (`docs/tone-of-voice.md`). Name buttons and headings exactly as the app does.
- **Pictures** (`guide/img/`) are the real app's, telling one story with made-up people. A step has one only where it helps you find something. Take them again when a screen changes. They need an empty database, so this drops the local `tennis` one:

  ```sh
  docker compose --profile e2e build api web-e2e
  docker compose --profile e2e rm -sf api web-e2e
  docker compose up -d --wait postgres
  docker compose exec -T postgres psql -U tennis -d postgres -c 'DROP DATABASE IF EXISTS tennis'
  docker compose --profile e2e up -d --wait api web-e2e
  docker compose --profile e2e run --rm --no-deps -v "$PWD/docs/ui/guide/img:/guide" e2e \
    npx playwright test --config playwright.guide.config.ts
  ```

  The story is `web/e2e/guide/screens.guide.ts`. It isn't a test and CI doesn't run it. It follows today's date, and needs ten days left in the month: the days its players pick are in this month's Stage. Start it by 21:00, London time: River Night is played this evening, a few minutes after the story makes it, so its scores can go in, and the story waits for it to start. A run takes about a quarter of an hour. Update the date at the foot of the guides and any they mention, and drop pictures no guide uses.
