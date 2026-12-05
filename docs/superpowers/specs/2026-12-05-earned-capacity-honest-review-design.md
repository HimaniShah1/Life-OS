# Earned capacity and the honest review: design

Date: 2026-12-05. Owner and only user: Himani. Status: draft for approval.
Builds on `2026-11-21-my-life-os-design.md`; where the two disagree, this one wins.

## Intent and why

Himani's real problem is not planning. In her words, she has "become used to not completing what I commit
myself". Life OS already plans well, but nothing in it reacts to whether she did the work: next week is built
as if last week went perfectly, a skipped task just sits unticked, and the "execution rate" in the review is
shown once and ignored. The live database has no day tasks yet: the app has been built, not used.

This round turns Life OS from a planner into an accountability partner:

1. **Earned capacity.** Next week's number of commitments is set by how many she actually kept this week.
   Fewer when she misses, more as she proves she can keep them, so keeping her word becomes a habit.
2. **The honest review.** Every week and every month the coach tells her, bluntly and with numbers, how she
   is really doing, names the worst pattern (for example adding goals every week and finishing none), and
   gives one order for what comes next.

Success: she opens the app every evening on her phone, every task gets an answer, and her share of promises
kept rises week over week, even if the number of promises starts small.

## Goals

- Every committed task ends each day with an explicit answer: done or not done. No silent misses.
- One headline number: promises kept out of promises made, this week.
- Next week's limit comes from this week's record, by a fixed published rule.
- She chooses next week's tasks herself, up to the limit, from a suggestion the coach pre-selects.
- The limit is enforced: a full week does not accept more tasks.
- A weekly and a monthly review in a blunt, evidence-only voice, ending with one instruction.
- Cost stays flat over years: earned capacity is pure code; the review sends a fixed-size summary, never
  raw history.

## Non-goals (this round)

- A long-term memory or profile of her that the planner reads. (Next round. The data recorded here feeds it.)
- Replanning across goals (the trek and weight-loss case), trackers for expenses or weight, bank connections.
- A hard cap on active goals. The review calls out too many open goals; enforcing a cap comes later if needed.
- Other users, sign-up, anything multi-user.
- Changing the goal planner's model (Workers AI Llama stays for planning).

## Anti-goals (a failure even if it works)

- **Shaming.** The earlier spec said "no guilt copy". This replaces it: the review is **brutally honest, not
  cruel**. Every hard sentence cites a number from her data. No insults, no "you should feel bad", no therapy
  talk, no padding with praise. She approved this sample as the right level:

  > **Week of 1–7 Dec. Kept 3 of 7.**
  > You added 2 new goals this week and finished none of the 5 you already had. That's the third week in a row
  > you've started more than you've finished. You're half-building everything.
  > The trek is about 3 weeks away and you did 1 of 3 walks.
  > **Next week: no new goals. Trek walks first, then two other tasks you choose. Nothing else.**

- **A backlog that grows.** Missed work must never pile up into next week. That teaches that commitments don't
  mean anything. Earned capacity shrinks the week instead.
- **Gaming the score.** Dropping or carrying a committed task does not rescue the score: only completed counts.
- **Invented facts.** The review may only state what the facts given to it say.
- **Cost that grows with history.**

## Constraints

- Existing stack: Next.js on Cloudflare Workers (OpenNext), D1, Access as the only login, offline write queue
  (`lib/mutate.ts`). New writes go through the same queue and must be idempotent like the others.
- Pure rules live in `lib/domain/` with unit tests; database access only in `lib/db/`; request schemas in
  `lib/api/schemas.ts`.
- Deploy with `opennextjs-cloudflare build` then `OPEN_NEXT_DEPLOY=true node_modules/.bin/wrangler deploy`
  (plain `npm run deploy` fails behind Access).
- The review uses Claude through the existing `ANTHROPIC_API_KEY` Worker secret and the pattern in
  `lib/roadmap/generate.ts` (model `claude-opus-5-5`, low effort, JSON schema output, typed errors). With no key
  (local dev), a plain template built from the same facts is shown instead.

## Approaches considered

- **A. Strict (chosen).** Store each week's limit and the tasks she chose; a "Choose your N" step in the weekly
  review; adding beyond the limit is refused. The only option that actually holds her to her word.
- **B. Soft.** Show score and limit, warn when over, never block. Rejected: the app already shows a warning
  she ignores; this is more of the same.
- **C. Coach trims for her.** Automatically cut routines to fit, no choosing step. Rejected: the promises
  become the app's, not hers, and choosing is itself the commitment.

For the review: **code finds the patterns, the AI only writes the words.** An all-AI review (send history, ask
for a verdict) was rejected because it costs more as history grows and can invent things. An all-template
review was rejected as the main path because it reads like a form, but it stays as the fallback.

## Part 1: Earned capacity

### Terms

- **Week**: as the app already defines it (`weekStart` / `weekEnd` in `lib/domain/dates.ts`).
- **Commitment**: a day task (horizon `day`, leaf) that she chose for a given week. Only commitments count.
- **Kept**: a commitment whose status is `completed`. Every other end state (`skipped`, `dropped`,
  `carried_forward`, still `planned` or `in_progress` after the week ends) is **not kept**.
- **Score**: kept / committed for the week, shown as "Kept 4 of 7".

### The rule (pure function, tested)

Given last week's `committed` (count) and `kept` (count):

- First week ever (no previous commitments): **limit = 7**, one a day.
- If `committed = 0` (she skipped choosing): limit stays at the previous limit.
- If kept / committed ≥ 0.8: **limit = max(committed + 1, round(committed × 1.15))**.
- Otherwise: **limit = max(1, kept + 1)**.

The weekly capacity in minutes (Settings) stays as a second ceiling: the chosen set's estimated minutes may not
exceed it; the existing over-capacity message covers that.

Example: committed 10, kept 4 (40%) → next week 5. Kept 5 of 5 → 6. Kept 6 of 6 → 7.

### Data

New migration `0009_commitments.sql`:

- `week_plans(week_start PK, task_limit, committed, kept, closed_at, created_at)`: one row per week; `committed`
  and `kept` are written when the week closes so later weeks can be computed even if tasks are edited.
- `week_commitments(id PK, week_start, goal_id REFERENCES goals ON DELETE SET NULL, title, provisional 0|1,
  UNIQUE (week_start, goal_id))`: the tasks she chose (or the coach's pick, while still provisional).

### The week's lifecycle (builder-check decisions, Claude's calls)

There is no scheduler, so weeks open and close lazily, on the first request that needs them (Home, the review
page, or a promise action). One server function, `ensureWeek(today)`, does all of it, idempotently:

1. **Close every past week that has a `week_plans` row and no `closed_at`.** Freeze `committed` and `kept` from
   its commitments and set `closed_at`. A week can also be closed early: pressing **Close today** on its last
   day closes it, so a Sunday-evening review sees a finished week. A Monday review works the same way.
2. **Weeks with no row (she was away)** get no row. The limit chain skips them: the next limit is computed from
   the last closed week that has commitments. The review reports the gap as a fact ("no check-ins for 3 weeks").
   That's a new pattern, **Absent**, at the top of the priority order.
3. **Open the current week.** If it has no row: first use ever means limit 7; otherwise apply the rule to the
   last closed week. Create the row with the coach's pre-selection saved as **provisional** commitments.

**Which week the review page targets:** the last finished week (or the current week once it has been closed
early). It shows that week's score and honest review, then "Choose your N" for the week that follows it.
Choosing for a week that has already started is allowed and replaces the provisional pick.

### Choosing the week

- **Where**: the "Choose your N" step at the end of the weekly review, after carry/drop. The same picker shows
  on Home whenever the current week's commitments are still provisional, including on first use.
- **What it lists**: that week's day tasks, which already exist because recurring instances are generated for
  it (`generateInstances`), plus any not-chosen tasks she adds. She can also add a task from the picker.
- **Pre-selection (the coach's suggestion)**: fill the limit in this order: tasks under goals with the nearest
  end date first, then tasks under goals that are behind pace, then by sort order. She can swap any of them.
- **Not chosen**: stays as a task with status `planned` but is **not a commitment**. Home shows only
  commitments as today's promises, with the others folded under "Not this week". Not-chosen tasks never count
  for or against her.
- **If she never confirms**: the provisional pick counts from the start of the week. It is frozen
  automatically at the end of the week's first day, and Home says so ("You didn't choose, so I picked your 5").

### What counts as a promise (Claude's call)

- **Only the picker, or the explicit "Make it a promise" action, creates a commitment.** No creation path
  commits a task on its own. That covers the goal planner, recurrence, carry, and adding a task on Home.
- **No creation path is refused.** New tasks are always saved, as "Not this week" extras that don't count. This
  keeps the planner, recurrence and the offline queue working unchanged.
- **The limit is enforced on promising.** "Make it a promise" (and the picker) refuses past the limit:
  "You've earned 5 this week. Finish them to unlock more." Extras can be done and ticked, but they never change
  the score. That closes the trick of adding easy tasks mid-week and ticking them.

### Commitments are locked (Claude's calls)

- **No carry for a missed commitment.** It ends as not kept. Carry and Drop stay for not-chosen tasks only.
  If the work is still needed, it is in the next week's pool (recurring tasks reappear anyway), never
  pre-selected ahead of others because it was missed.
- **While its week is open, a committed task can't be moved to another date or deleted.** The API refuses,
  and the UI hides those actions. Dropping it is allowed and counts as not kept. This stops a missed promise
  from quietly disappearing.
- **The score is frozen.** `week_commitments` also stores the task's title, so closed weeks keep their numbers
  and their history even if a goal is deleted later. The foreign key uses `ON DELETE SET NULL`, not cascade.

### The evening check-in

- Each of today's commitments on Home gets two actions: **Done** (existing tick) and **Not done** (sets
  `skipped` through the existing `skipTask`, which already logs history).
- A **Close today** button marks every still-open commitment of today as `skipped`. Anything left open when
  the week ends counts as not kept anyway.
- Home shows the week's line: "Kept 3 of 5 this week · 2 to go".

## Part 2: The honest review

### Patterns (pure functions in `lib/domain/`, tested)

Each detector returns either nothing or a fact with its numbers. Thresholds are constants, easy to tune.

| Pattern | Fires when |
|---|---|
| Goal-hopping | In the last 28 days she added more non-day goals than she completed, and added at least 2 |
| Too many open fronts | More than 3 open top-level goals, and most of them are under 25% progress |
| Stalled goal | An open goal with no completed task under it for 14 days |
| Skipped routine | The same recurring task was not kept in 3 consecutive weeks |
| Trend | Kept rate over the last 4 weeks, rising, flat or falling |
| Deadline at risk | A goal behind pace (existing pace rules) that ends within 30 days |
| Overcommitting | She chose to the limit and kept under half, 2 weeks running |
| Absent | One or more whole weeks since the last closed week with no check-ins |

The weekly facts are: the week's score, the limit for next week, and every pattern that fired, worst first by
a fixed priority (absent, deadline at risk, goal-hopping, too many open fronts, skipped routine, stalled goal,
overcommitting, trend). The monthly facts are the same over the calendar month, plus the score of each week
that **starts** in that month (Claude's call: no prorating, so the monthly figures match the weekly cards).

### Writing the review

- One Claude call per week and per month, at most. Input is only the facts above (a few hundred tokens) plus a
  fixed instruction block, never raw task history. Output, by JSON schema: `headline`, `body` (2 to 5 short
  sentences), `order` (one instruction for next week or month).
- Instructions to the model: state only the facts given; worst pattern first; plain blunt sentences; no
  insults, no praise padding, no therapy language; exactly one order, concrete and checkable.
- Without a key, or if the call fails, a template writes the same three parts from the facts.

### When it appears

- **Weekly**: generated the first time the weekly review page for a finished week is opened, and shown at the
  top of that page and as a card on Home until the next week's choosing is done.
- **Monthly**: generated the first time the review page is opened after a month ends, shown above the weekly one.
- Stored in a new `coach_reviews(kind 'week'|'month', period_start, facts JSON, headline, body, order_text,
  source 'ai'|'template', created_at, PRIMARY KEY (kind, period_start))`. Generated once; never silently
  rewritten. Past reviews are readable from History.

### Cost

About 4 to 5 calls a month, each a fixed small size, so a few cents a month, flat over time. Earned capacity
and the patterns make no AI calls.

## What's left to the builder

- Exact screen layout of the picker, the Not done action and the review card, following the existing design
  system and components (`TaskList`, `CarryOrDrop`, `ReviewNotes`).
- Where the "Not this week" fold sits on Home.
- Prompt wording within the rules above.
- Tests: the limit rule, the scoring rule, each pattern detector, the pre-selection order, `ensureWeek`
  (closing, gaps, early close, idempotence), refusing a promise when the week is full, the lock on committed
  tasks, and the template fallback.
