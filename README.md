# My Goals

Personal goal tracker on Cloudflare: one Worker (Hono API + static React app) and one D1 database.
Stack: React, TypeScript, Tailwind v4, shadcn-style components, Hono, D1.

## Run locally
    npm install
    npm run db:local
    npm run dev

## Deploy
    npx wrangler login
    npx wrangler d1 create goals-db        # paste the returned database_id into wrangler.jsonc
    npm run db:remote
    npm run deploy

## Lock it down (it is a single-user app with no login of its own)
Cloudflare Zero Trust > Access > Applications: add the Worker's URL and allow only your email.

## How the numbers work
- Leaf goal progress = current / target (target 1 with no unit = checkbox).
- Parent progress = average of its sub-goals (week > month > year).
- Pace = progress minus share of the period elapsed. Within 10 points = on track.
- Weekly capacity = sum of est. hours of this week's goals vs your capacity setting.
- Review: unfinished weekly goals can be carried to next week (only the remainder) or dropped.
