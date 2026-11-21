# My Life OS: design

Date: 2026-11-21. Owner and only user: Himani. Status: draft for approval.

## Intent and why

A personal app to run her life, used for the rest of her life: goals at four levels, a library of
things to learn, watch, read or do, honest progress against time, and a weekly review. The aim is a
feeling, not a feature list. Opening it on a phone or a laptop should make her want to start the
first task. The app does that by showing her own life (her photos) next to the work that leads to it,
and by telling her the truth about where she stands.

The visual source is `My Life OS Design Reference Package.png` (palette, type, icon style, five
mobile screens, one desktop screen, 15 photo slots). Build to it. Do not invent a different style.

## Goals

- Mobile first, fully usable on desktop. Light mode only.
- Quick access: add a goal or tick a task in one or two taps from Home.
- Reliable: installable PWA, opens instantly, never loses a change made offline.
- Honest numbers: progress, pace (progress minus share of period elapsed), weekly capacity.
- Every photo in the app can be replaced by the user, with no code change.
- Gamified layer (level, streak, XP) inside the same app, switchable off in settings.

## Non-goals

- Other users, sharing, accounts, social features.
- Dark mode.
- Native apps.

## Anti-goals (a failure even if it works)

- Looks like a generic AI app: white cards, a teal accent, stock icons.
- Fake rewards. XP comes only from work really completed.
- Guilt copy. When she is behind the app says so plainly and shows the next small step.

## Constraints

- Next.js (App Router, TypeScript, Tailwind v4), deployed to Cloudflare Workers with the OpenNext
  adapter, so the existing D1 database and Cloudflare Access protection carry over.
- Photos are private pictures of a person. Store them in a private R2 bucket and serve them only
  through a route behind Cloudflare Access. Never a public bucket URL.
- Fonts: Playfair Display for headings, Inter for UI, loaded with `next/font`.

## Design system (extracted from the package)

- Colors: background #F9F5EF, surface #FFFFFF, text #0F0F0F, muted #6B6B6B, border #E5E0D9.
  Status: ahead/success #16A34A, behind/warning #DC2626, on track/info #2563EB.
- Spacing on an 8pt scale: 8, 16, 24, 32, 48.
- Icons: minimal outline set (Home, Goals, Library, Progress, Calendar, Review, Learn, Watch, Read,
  Do, Finance, Health, Relationships, Travel, Settings, More). Use lucide outline icons matched to
  the package, since the user's own set is not supplied as files.
- Controls: year/month/week/day segmented tabs, checkbox, black square plus button, round play
  button, slim progress bar with percent, status pills (On track, Behind, Ahead), streak, level and
  XP badges.

## Screens

Mobile has a bottom bar (Home, Goals, Library, Progress). Desktop has a left sidebar.

1. **Home.** Full-bleed photo of her, the line "You said you wanted that life. Are you acting like
   it today?", how much of today's time is used, today's task list with durations, "Start Next Task".
2. **Goals.** Year/Month/Week/Day tabs. Each goal row has its area photo, title, percent and a pace
   pill. Plus button adds a goal.
3. **Goal detail.** Area label, title, progress against time elapsed, the gap in percentage points,
   a plain sentence about it, the next action, milestones with a count.
4. **Weekly review.** Planned, completed and capacity hours; an over-planned warning; unfinished
   work with Carry (remainder only) or drop; wins, blockers and next focus notes.
5. **Library.** Four large photo tiles: Learn, Watch, Read, Do. Inside Learn, topic folders with a
   checklist, resources and notes.
6. **Desktop home.** Sidebar, hero photo with the same line, today list, this-week stats,
   capacity, and a row of goals at a glance.
7. **Progress.** Streak, level, XP and the history behind them (the gamified layer).

## Photos: the flexible part

- 15 named slots from the package: Career, Coding, Speaking, Study, Fitness, Tennis, Travel, Explore,
  Friends, Family, Relationship, Home, Calm, Financial Freedom, Vision (the Life by 27).
- Each goal area, Library tile and hero points at a slot, not a file.
- She changes a photo by tapping "Change photo" on it (or in Settings, a grid of all slots). The
  browser resizes it (max 2000px on the long side, WebP), uploads it to R2, and the slot updates at
  once. A slot with no photo shows a flat warm-grey tile with its name, never a broken image.
- She can also add a custom slot and attach it to a goal.
- The first set of photos is uploaded by her. Until then, crops from the package board are used as
  low-resolution placeholders and flagged in Settings as "low quality, replace".

## Data (D1 unless noted)

goals (year/month/week/day horizon, parent, target, current, unit, est_hours, start and end dates,
area), library_items (kind: learn/watch/read/do, status, link, topic), topics (folder, roadmap
checklist), notes (attached to a goal, topic or item), photo_slots (slot key, R2 key, updated
time), xp_events (reason, points, time), settings (weekly capacity, gamification on/off).
Photo files live in R2.

## Rules carried over from the current app

Leaf progress is current over target (target 1 with no unit is a checkbox). A parent's progress is
the average of its children. Pace is progress minus the share of the period elapsed; within 10
points is on track. Weekly capacity is the sum of this week's estimated hours against the setting.
Review carries only the unfinished remainder forward.

## Gamified layer

XP is awarded when a task is completed, scaled by its estimated hours. The streak counts days with
at least one completed task. Level is derived from total XP. A setting hides every badge. No XP for
edits, only for finished work.

## Approaches considered

1. **Next.js on Cloudflare (OpenNext) with D1 and R2. Chosen.** Keeps D1 and Access, adds private
   photo storage, one deploy.
2. Next.js on Vercel with a hosted database. Easy deploy, but moves the data off Cloudflare,
   drops Access, and photos need a separate private store.
3. Keep the Vite app and add the new design. Lowest work, but she asked for Next.js.

Photo storage: R2 behind an Access-protected route (chosen) over storing images inside D1
(size limits, slow) and over a public bucket (her private photos would be reachable by link).

## Delivery order

1. Foundation: Next.js project, design tokens, fonts, D1 schema, Access-safe image route.
2. Core screens: Home, Goals, Goal detail, Weekly review, Library, with quick-add.
3. Photo slots and upload.
4. PWA: installable, cached shell, queued offline writes.
5. Gamified layer.
6. AI roadmap for learning topics, with every link checked before it is saved.

## Left to the builder

Exact copy beyond the Home line, empty states, animation details, the XP formula numbers, how the
offline write queue resolves conflicts (single user, so last write wins), and the migration of any
existing goals from the old app (the current database is empty).

## Decisions added after the builder check

Marked (call) where the builder, not Himani, settled it. Change any of them.

- **Design package location.** `/Users/himanishah/Downloads/goals-app/My Life OS Design Reference
  Package.png` (1536x1024). Copy it to `docs/design/` and delete the stray copy in `node_modules`.
  Step 1 of the plan is to read it and list every screen, token and photo tile. Himani checks each
  screen against it by screenshot after it is built (call).
- **Existing infrastructure.** Nothing is deployed. `wrangler.jsonc` still holds the placeholder
  `REPLACE_AFTER_d1_create`, so there is no live D1 database, no Access policy and nothing to
  migrate. Setup is new: create D1 and R2, create the Access policy. The old schema
  (`migrations/0001_init.sql`: goals, settings, reviews) is the base for the new one; columns are
  added, not redesigned (call).
- **Access scope.** Access sits in front of the whole hostname, so one policy covers the app and
  the photo route. The service worker never caches photos or API responses that came from an
  Access login redirect; a queued write that gets a redirect stays queued and the app shows
  "Sign in again to sync" (call).
- **Offline.** Reads: the app shell and the last loaded data per screen come from cache. Writes
  (ticks, new goals, notes) queue locally and replay in order. Photo uploads need a connection and
  say so (call). No sync engine in v1.
- **Tasks.** A task is a day-horizon goal (target 1, optional est_hours). `horizon` gains `day`.
  Goals of every horizon can be ticked; XP applies to day and week goals only, so a parent does
  not pay twice (call). "Start Next Task" opens the next unfinished task and starts a visible
  timer for it; the timer's elapsed time is saved as `actual_hours` on the goal (call).
- **Goal tree.** The Goals tab filters by horizon tab and shows each goal's children indented.
  A child's dates are clamped to its parent's range on save. Pace uses the goal's own start and end
  dates (call).
- **Today's time used.** Estimated hours of today's tasks against a daily capacity setting
  (default: weekly capacity divided by 7). Review's "completed" hours are est_hours of finished
  goals, and actual hours are shown beside them when a timer was used (call).
- **Photo slots and areas.** Areas are a fixed starter list, each with a default slot: Career and
  Coding use Career/Coding, Health uses Fitness, Life uses Travel, Relationships uses Relationship,
  Finance uses Financial Freedom, Learn uses Study, Watch/Read/Do use extra slots with the same
  names. Home's hero uses Vision. Areas and slots can both be added and renamed in Settings (call).
- **AI roadmap (last step).** Claude API called from the Worker, key in a Worker secret. User
  triggered, once per topic, editable afterwards. A link is kept only if a server fetch returns a
  success status; a link that cannot be checked is saved but marked unverified (call).
- **Tests.** Unit tests for pace, progress roll-up, capacity, XP and streak maths and for the
  offline write queue. Screens are checked by screenshot (call).
- **Frozen vs open.** Everything above is frozen for planning except exact XP numbers and the
  Progress screen layout, which the package does not show; the builder proposes both and Himani
  approves them when she sees them.
