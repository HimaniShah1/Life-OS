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

- **Access is the only login.** There is no login code in the app. Access sits in front of the whole hostname, including the photo route.
- **Photos** live in a private R2 bucket and are served only by `/api/images/[id]`. Settings lists every image, with where it is used. Adding or replacing one opens a cropper: pan, zoom, pick the shape, preview, save. The browser saves the cropped result as WebP at 2000 px at most.
- **"Today" comes from your device.** The browser stores its local date in a `today` cookie, so a server running in UTC never shows tomorrow's tasks at 11 pm.
- **Offline writes** go into an IndexedDB queue and replay in order. Each write carries an id the server uses to apply it once. If Access has expired the session, the write stays queued and the app shows "Sign in again to sync". Photo uploads and roadmaps need a connection.
- **Pace** is progress minus share of the period elapsed. Within 10 points is on track.
- **XP** is 10 plus 10 per estimated hour, only for finished day and week goals. Unticking removes it. The XP numbers and the Progress layout are proposals for you to approve or change in `lib/domain/gamify.ts`.
- **Roadmap** calls Claude (`claude-opus-5-5`) from the Worker, once per topic. Links are checked from the server: a 404 is dropped, a link that cannot be checked is kept and marked unverified.

## Layout

`app/` screens and API routes, `components/` UI, `lib/domain/` pure maths (tested), `lib/db/` D1 access,
`lib/offline/` write queue, `lib/photos/` upload and resize, `lib/roadmap/` AI roadmap, `migrations/` SQL, `scripts/` seed and icons.
