# My Life OS

A personal goals app. Next.js on Cloudflare Workers, D1 for data, R2 for private photos.
Goals at four horizons (year, month, week, day), a learning library, honest pace against time,
a weekly review, replaceable photos, offline-safe writes and an optional XP layer.

Design: `docs/superpowers/specs/2026-11-21-my-life-os-design.md`. Plan: `docs/superpowers/plans/2026-11-21-my-life-os.md`.
Visual source: `docs/design/My Life OS Design Reference Package.png`.

## Run it locally

```bash
npm install
npm run db:local                 # applies migrations to the local D1
npx tsx scripts/seed-photos.ts   # optional: loads docs/design/photos into the local R2
npm run dev                      # http://localhost:3000
npm test                         # unit, database and offline queue tests
```

The photos in `docs/design/photos` are git-ignored because they are private pictures.
For the roadmap helper locally, put `ANTHROPIC_API_KEY=...` in `.dev.vars` (see `.dev.vars.example`).

## Deploy (you run these once)

1. `npx wrangler login`
2. `npx wrangler d1 create life-os-db` and paste the printed `database_id` into `wrangler.jsonc` in place of `REPLACE_AFTER_d1_create`.
3. `npx wrangler r2 bucket create life-os-photos`
4. `npm run db:remote` (applies migrations 0001 to 0003)
5. `npx tsx scripts/seed-photos.ts --remote` (uploads your photos; skip if you would rather upload from Settings)
6. `npx wrangler secret put ANTHROPIC_API_KEY` (only needed for "Suggest a roadmap")
7. `npm run deploy`
8. In Cloudflare Zero Trust, add an Access application for the whole hostname (the workers.dev URL or your domain) that allows only your email.

### Check it is private

- Open the URL in a private window: the Access login must appear.
- In the same window open `/api/images/1`: it must also ask you to sign in.
- Sign in on your phone, add it to the home screen, turn on airplane mode, tick a task, turn airplane mode off, and confirm the tick saved once.

When those pass, delete the `legacy/` folder (the old Vite app) and commit.

## How it works

- **Access is the only login.** There is no login code in the app. Access sits in front of the whole hostname, including the image route.
- **Your goals, life areas and pictures are rows in D1, not code.** Add, rename, reorder or hide life areas in Settings. Pictures, the Home hero and the Library tiles are set there too.
- **Goals.** Year, month, week and day, any level optional. Fields: title, description, life area, status, start date, due date (`end_date`), type (`horizon`), estimated minutes, image, sort order. Parent progress is never stored: it is the average of its children (`lib/domain/progress.ts`).
- **Task states:** planned, in progress, completed, skipped, dropped, carried forward. Dropping and carrying keep the task and its history. A dropped task with nothing done leaves the plan; what was already done still counts as time worked.
- **Weekly review.** Planned, completed, remaining and capacity minutes. Carry creates next week's task with only the time still owed (planned 90, done 30 carries 60) and closes the old one as carried forward. Drop keeps it as history.
- **Capacity** is in minutes against the weekly capacity in Settings, with over-capacity shown on Home and in the review.
- **Recurring tasks** (daily, chosen weekdays, weekly, monthly) make real day tasks for the next 14 days each time Home or the review opens. One task per rule per date is enforced by an index, so two devices never duplicate.
- **History** (`/history`) is an append-only event log: completed, reopened, carried, dropped, skipped. Nothing is derived or invented.
- **XP** rules live in `XP_RULES` in `lib/domain/gamify.ts`. XP, level and streak each have a Settings switch, and switching them off hides them without deleting any history.
- **Images** are served only by `/api/images/[id]`. Adding or replacing one opens a cropper where you frame the photo three times: portrait, wide and square. Each shape keeps its own pan and zoom and is saved as its own WebP (2000 px at most), so framing one never changes the others. Each place on screen asks for its shape (`?shape=`). An older image with a single file serves that file for every shape. Replacing keeps the id, so every goal, area and tile that uses it follows.
- **Library** items have four states (want to, in progress, completed, dropped), an optional link with a domain and a verification state (pending, verified, failed, manually verified), and notes. A topic shows its checklist, its resources and your notes. Links the AI roadmap suggests are checked from the server and stay "not checked yet" if they could not be.
- **Offline.** Every write goes through one queue (`lib/mutate.ts`, `lib/offline/queue.ts`, `syncPendingChanges` in `lib/sync`). Ticks update at once. A task added offline shows on Home as "waiting to sync". Writes replay in order, and the server applies each once (creates carry an operation id, status changes set a state). If Access has expired, the write stays queued and the app shows "Sign in again to sync". Image uploads and roadmaps need a connection.
- **"Today"** comes from the timezone setting if set, else from your device through a `today` cookie.
- **API.** Next.js route handlers on the same Worker, with zod schemas in `lib/api/schemas.ts`. Database access is only in `lib/db/`. There is no Hono in this app.
- **Roadmap** calls Claude (`claude-opus-5-5`) from the Worker, once per topic.

## Layout

`app/` screens and API routes, `components/` UI, `lib/domain/` pure maths (tested), `lib/db/` D1 access and task operations,
`lib/api/` request schemas, `lib/sync` and `lib/offline/` write queue, `lib/photos/` upload and crop maths, `lib/roadmap/` AI roadmap,
`migrations/` SQL, `scripts/` seed and icons.
