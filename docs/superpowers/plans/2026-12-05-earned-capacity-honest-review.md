# Earned Capacity and Honest Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Next week's number of promises is earned from this week's record, every promise gets an explicit done/not done, and a blunt weekly and monthly review calls out her patterns with numbers.

**Architecture:** Pure rules (limit, score, pre-selection, pattern detectors) live in `lib/domain/` and are unit-tested. One idempotent server function `ensureWeek` in `lib/db/commitments.ts` opens and closes weeks lazily on page load. The honest review computes facts in code, then asks Claude (`claude-opus-5-5`, low effort, JSON schema) to word them, with a template fallback, and stores each review once in D1.

**Tech Stack:** Next.js App Router on Cloudflare Workers (OpenNext), D1, zod, vitest (`unit` and `db` projects), `@anthropic-ai/sdk`.

**Spec:** `docs/superpowers/specs/2026-12-05-earned-capacity-honest-review-design.md`

## Global Constraints

- Limit rule: first week ever **7**; kept/committed **≥ 0.8** → `max(committed + 1, round(committed × 1.15))`; otherwise `max(1, kept + 1)`; a week with `committed = 0` keeps the previous limit.
- Only `completed` is kept. `skipped`, `dropped`, `carried_forward`, `planned`, `in_progress` at close are not kept.
- A task belongs to the week containing its `endDate` (same as `weekLeaves` in `lib/domain/capacity.ts`). Only leaf `day` tasks can be commitments.
- Only the picker or "Make it a promise" creates a commitment. No creation path is ever refused for being over the limit.
- Refusal copy, exact: `You've earned ${limit} this week. Finish them to unlock more.`
- Auto-pick copy, exact: `You didn't choose, so I picked your ${n}.`
- While its week is open, a committed task cannot change `startDate`/`endDate`, be deleted, or be carried. Dropping is allowed.
- Review voice: only stated facts, worst pattern first, blunt, no insults, no praise padding, no therapy language, exactly one order.
- Pattern thresholds: goal-hopping window **28 days**, at least **2** added; open fronts **> 3** goals, most **< 25%**; stalled **14 days**; skipped routine **3** consecutive weeks; deadline at risk within **30 days**; overcommitting kept **< 0.5** at full limit **2** weeks running; priority order: absent, deadline at risk, goal-hopping, too many open fronts, skipped routine, stalled goal, overcommitting, trend.
- Database access only in `lib/db/`; request schemas in `lib/api/schemas.ts`; client writes only through `mutate()` in `lib/mutate.ts`.
- Deploy: `npx opennextjs-cloudflare build` then `OPEN_NEXT_DEPLOY=true node_modules/.bin/wrangler deploy`. Never `npm run deploy`.

## Review Focus

1. **A parent goal deleted while its child task is committed.** Deleting cascades to children, so the lock check must cover descendants too. Expected: the delete is refused. Test added in Task 4.
2. **Two devices load Home at the same moment in a new week.** Both call `ensureWeek`. Expected: exactly one `week_plans` row and no duplicate commitments (`INSERT OR IGNORE` plus the unique key). Test added in Task 3.
3. **A promise queued offline that is refused on replay because the week filled up meanwhile.** Expected: the queue reports `dropped` with the refusal copy, and the UI shows it rather than silently succeeding. Test added in Task 5.
4. **The week-start setting changed mid-week**, so `weekStart(today)` no longer matches a stored `week_start`. Expected: the current week is opened under the new key and older rows still close. Nothing crashes, and a duplicate open week is fine. Test added in Task 3.
5. **Claude returns a refusal, malformed JSON, or the key is missing.** Expected: the template review is stored with `source: 'template'`, and the page never errors. Test added in Task 9.

---

### Task 1: Limit and score rules

**Files:**
- Create: `lib/domain/commitments.ts`
- Test: `tests/domain/commitments.test.ts`

**Interfaces:**
- Produces: `FIRST_LIMIT = 7`; `isKept(status: GoalStatus): boolean`; `score(statuses: GoalStatus[]): { committed: number; kept: number }`; `nextLimit(last: { committed: number; kept: number; limit: number } | null): number`; `refusalMessage(limit: number): string`; `autoPickMessage(n: number): string`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { FIRST_LIMIT, isKept, nextLimit, refusalMessage, score } from "@/lib/domain/commitments";

describe("nextLimit", () => {
  it("starts at one a day", () => expect(nextLimit(null)).toBe(FIRST_LIMIT));
  it("shrinks to kept + 1 below 80%", () => expect(nextLimit({ committed: 10, kept: 4, limit: 10 })).toBe(5));
  it("never goes below 1", () => expect(nextLimit({ committed: 5, kept: 0, limit: 5 })).toBe(1));
  it("grows by at least one at 80% or more", () => {
    expect(nextLimit({ committed: 5, kept: 5, limit: 5 })).toBe(6);
    expect(nextLimit({ committed: 5, kept: 4, limit: 5 })).toBe(6);
    expect(nextLimit({ committed: 20, kept: 20, limit: 20 })).toBe(23);
  });
  it("keeps the limit when nothing was committed", () => expect(nextLimit({ committed: 0, kept: 0, limit: 6 })).toBe(6));
});

describe("score", () => {
  it("counts only completed as kept", () => {
    expect(score(["completed", "skipped", "dropped", "carried_forward", "planned", "in_progress", "completed"])).toEqual({ committed: 7, kept: 2 });
    expect(isKept("completed")).toBe(true);
    expect(isKept("dropped")).toBe(false);
  });
});

it("uses the exact refusal copy", () => expect(refusalMessage(5)).toBe("You've earned 5 this week. Finish them to unlock more."));
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run --project unit tests/domain/commitments.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement the exports above in `lib/domain/commitments.ts`** with the Global Constraints values.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run --project unit tests/domain/commitments.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/domain/commitments.ts tests/domain/commitments.test.ts
git commit -m "feat: earned capacity limit and score rules"
```

### Task 2: Coach pre-selection

**Files:**
- Modify: `lib/domain/commitments.ts`
- Test: `tests/domain/commitments.test.ts`

**Interfaces:**
- Consumes: `ancestors(goals, id)` from `lib/domain/tasks.ts`; `buildTree`, `pace` from `lib/domain/progress.ts`.
- Produces: `suggestCommitments(pool: Goal[], goals: Goal[], limit: number, today: string): number[]`, which returns task ids in pick order, at most `limit` of them.

Order: (1) tasks whose top-level ancestor has the earliest `endDate` (tasks with no parent go last in this key); (2) ties broken by whether any ancestor is `behind` or `overdue` by `pace` (behind first); (3) then `endDate`, then `sortOrder`, then `id`. Only open (`planned`/`in_progress`) leaf `day` tasks in `pool` are eligible.

- [ ] **Step 1: Write the failing tests**

```ts
import { goal } from "./helpers";
import { suggestCommitments } from "@/lib/domain/commitments";

describe("suggestCommitments", () => {
  it("puts the nearest deadline first and stops at the limit", () => {
    const trek = goal({ id: 100, horizon: "month", endDate: "2026-12-28" });
    const read = goal({ id: 200, horizon: "year", endDate: "2026-12-31" });
    const a = goal({ id: 1, horizon: "day", parentId: 200, startDate: "2026-12-08", endDate: "2026-12-08" });
    const b = goal({ id: 2, horizon: "day", parentId: 100, startDate: "2026-12-09", endDate: "2026-12-09" });
    const c = goal({ id: 3, horizon: "day", startDate: "2026-12-07", endDate: "2026-12-07" });
    const all = [trek, read, a, b, c];
    expect(suggestCommitments([a, b, c], all, 2, "2026-12-07")).toEqual([2, 1]);
  });
  it("skips closed tasks", () => {
    const t = goal({ id: 9, horizon: "day", status: "completed", endDate: "2026-12-08" });
    expect(suggestCommitments([t], [t], 5, "2026-12-07")).toEqual([]);
  });
});
```

- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run --project unit tests/domain/commitments.test.ts`. Expected: FAIL, `suggestCommitments` is not exported.
- [ ] **Step 3: Implement `suggestCommitments`** in `lib/domain/commitments.ts`.
- [ ] **Step 4: Run to verify it passes.** Same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: coach pre-selection for the weekly pick`

### Task 3: Week storage and `ensureWeek`

**Files:**
- Create: `migrations/0009_commitments.sql`, `lib/db/commitments.ts`
- Test: `tests/db/commitments.test.ts`

**Interfaces:**
- Consumes: Task 1 and 2 exports; `listGoals`; `weekStart`, `weekEnd`, `addDays` from `lib/domain/dates.ts`.
- Produces:
  - `interface WeekPlan { weekStart: string; limit: number; committed: number; kept: number; provisional: boolean; autoPicked: boolean; closedAt: string | null }`
  - `interface Commitment { id: number; weekStart: string; goalId: number | null; title: string }`
  - `getWeekPlan(db, weekStart): Promise<WeekPlan | null>`
  - `listCommitments(db, weekStart): Promise<Commitment[]>`
  - `listClosedWeeks(db): Promise<(WeekPlan & { items: (Commitment & { kept: boolean; recurrenceId: number | null })[] })[]>`, newest first
  - `ensureWeek(db, today): Promise<WeekPlan>`
  - `chooseCommitments(db, weekStart, goalIds: number[], today): Promise<WeekPlan>`, which throws `ValidationError(refusalMessage(limit))` past the limit
  - `promise(db, goalId, today): Promise<WeekPlan>`
  - `closeToday(db, today): Promise<{ skipped: number; weekClosed: boolean }>`
  - `committedOpenGoalIds(db): Promise<Set<number>>`, the goal ids in weeks without `closed_at`

Schema:

```sql
CREATE TABLE week_plans (
  week_start  TEXT PRIMARY KEY,
  task_limit  INTEGER NOT NULL CHECK (task_limit >= 1),
  committed   INTEGER NOT NULL DEFAULT 0,
  kept        INTEGER NOT NULL DEFAULT 0,
  provisional INTEGER NOT NULL DEFAULT 1 CHECK (provisional IN (0,1)),
  auto_picked INTEGER NOT NULL DEFAULT 0 CHECK (auto_picked IN (0,1)),
  closed_at   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE week_commitments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  week_start TEXT NOT NULL REFERENCES week_plans(week_start) ON DELETE CASCADE,
  goal_id    INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  title      TEXT NOT NULL,
  UNIQUE (week_start, goal_id)
);
CREATE INDEX idx_commitments_goal ON week_commitments(goal_id);
```

What `ensureWeek` does, in order:
1. Close each row with `closed_at IS NULL` and `week_start < weekStart(today)`. It writes `committed`/`kept` from `score` over the current statuses of its commitments; a commitment whose goal is gone counts as not kept.
2. If the current week's row is `provisional` and `today > week_start`, set `provisional = 0, auto_picked = 1`.
3. If there is no current row: `limit = nextLimit(last closed row with committed > 0, or null)`. Then `INSERT OR IGNORE` the row and `INSERT OR IGNORE` commitments from `suggestCommitments` over the week's day tasks.

`closeToday` sets every open commitment whose task `endDate === today` to `skipped` through `skipTask`. If `today === weekEnd(week_start)`, it also closes the week.

- [ ] **Step 1: Write the failing tests** in `tests/db/commitments.test.ts`. Follow the `beforeEach` cleanup style of `tests/db/tasks.test.ts` and also clear `week_plans`.

```ts
it("opens the first week at 7 with a provisional pick", async () => {
  for (let i = 0; i < 9; i++) await dayTask("2026-12-08");
  const w = await ensureWeek(db, "2026-12-07");
  expect(w).toMatchObject({ limit: 7, provisional: true });
  expect(await listCommitments(db, w.weekStart)).toHaveLength(7);
});
it("is idempotent when called twice at once", async () => {
  await Promise.all([ensureWeek(db, "2026-12-07"), ensureWeek(db, "2026-12-07")]);
  const n = await db.prepare("SELECT COUNT(*) c FROM week_plans").first<{ c: number }>();
  expect(n!.c).toBe(1);
});
it("auto-picks after the first day", async () => {
  await ensureWeek(db, "2026-12-07");
  expect(await ensureWeek(db, "2026-12-08")).toMatchObject({ provisional: false, autoPicked: true });
});
it("closes last week and earns kept + 1", async () => {
  // week of 2026-11-30: commit 5, complete 2, then open the next week
  expect((await ensureWeek(db, "2026-12-07")).limit).toBe(3);
  expect(await getWeekPlan(db, "2026-11-30")).toMatchObject({ committed: 5, kept: 2 });
});
it("skips gap weeks when computing the limit", async () => {
  // week of 2026-11-16: commit 4, complete 4; then nothing until 2026-12-07
  expect((await ensureWeek(db, "2026-12-07")).limit).toBe(5);
  expect(await getWeekPlan(db, "2026-11-23")).toBeNull();
});
it("refuses to choose past the limit with the exact copy", async () => {
  await expect(chooseCommitments(db, ws, eightIds, "2026-12-07")).rejects.toThrow("You've earned 7 this week. Finish them to unlock more.");
});
it("close today skips open promises due today and closes the week on its last day", async () => {
  // two promises due 2026-12-13 (the Sunday), one completed
  expect(await closeToday(db, "2026-12-13")).toEqual({ skipped: 1, weekClosed: true });
  expect(await getWeekPlan(db, "2026-12-07")).toMatchObject({ committed: 2, kept: 1 });
});
it("opens under a new key after the week-start setting changes", async () => {
  await ensureWeek(db, "2026-12-09");
  setWeekStartsOn(7);
  await expect(ensureWeek(db, "2026-12-10")).resolves.toMatchObject({ weekStart: weekStart("2026-12-10") });
  setWeekStartsOn(1);
});
```

- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run --project db tests/db/commitments.test.ts`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Add the migration and implement `lib/db/commitments.ts`** with the interfaces above.
- [ ] **Step 4: Run to verify it passes.** Same command. Expected: PASS.
- [ ] **Step 5: Run the whole suite.** Run: `npm test`. Expected: all pass, since the migration is picked up by `readD1Migrations`.
- [ ] **Step 6: Commit** `feat: week plans, commitments and ensureWeek`

### Task 4: Lock committed tasks

**Files:**
- Modify: `lib/db/tasks.ts` (`updateGoalTracked`, `carryTask`), `app/api/goals/[id]/route.ts` (DELETE)
- Create: `lib/db/locks.ts`
- Test: `tests/db/commitments.test.ts`

**Interfaces:**
- Consumes: `committedOpenGoalIds`.
- Produces: `assertUnlocked(db, goalId: number, change: "date" | "delete" | "carry"): Promise<void>`. It throws `ValidationError("This is a promise for this week. You can drop it, but it counts as not kept.")` when the goal **or any descendant** is a commitment in an open week.

- [ ] **Step 1: Write the failing tests**

```ts
it("refuses moving, deleting or carrying a committed task, but allows drop", async () => {
  await expect(updateGoalTracked(db, t.id, { endDate: "2026-12-10" }, D)).rejects.toThrow(/promise for this week/);
  await expect(carryTask(db, t.id, D, "2026-12-14")).rejects.toThrow(/promise for this week/);
  expect((await dropTask(db, t.id, D)).status).toBe("dropped");
});
it("refuses deleting a parent whose child is committed", async () => {
  await expect(assertUnlocked(db, parent.id, "delete")).rejects.toThrow(/promise for this week/);
});
```

- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run --project db tests/db/commitments.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `assertUnlocked`** and call it from `updateGoalTracked` (only when the patch has `startDate` or `endDate`), from `carryTask`, and from the DELETE handler before `deleteGoal`.
- [ ] **Step 4: Run to verify it passes.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: lock promised tasks while their week is open`

### Task 5: API for choosing, promising and closing the day

**Files:**
- Create: `app/api/weeks/[weekStart]/route.ts` (GET plan + commitments; PUT choose), `app/api/commitments/route.ts` (POST promise), `app/api/days/[day]/close/route.ts` (POST)
- Modify: `lib/api/schemas.ts`
- Test: `tests/db/commitments.test.ts`, `tests/offline/` (queue test)

**Interfaces:**
- Consumes: Task 3 functions; `respond`, `clientDate` from `lib/db/http.ts`.
- Produces schemas `weekChoose = z.object({ goalIds: z.array(id).max(50) })`, `promiseCreate = z.object({ goalId: id })`. Responses are a `WeekPlan` JSON (close returns `{ skipped, weekClosed }`). Refusals are a 400 with the refusal copy as the error (the existing `ValidationError` path in `respond`).

- [ ] **Step 1: Write the failing tests.** These are route tests calling the handlers with `new Request(...)` in the db project: a PUT over the limit returns 400 with the exact copy, and a POST promise into a full week returns 400. Add an offline queue test in `tests/offline/`: an op whose replay gets that 400 ends `dropped` with `error === "You've earned 1 this week. Finish them to unlock more."`.
- [ ] **Step 2: Run to verify it fails.** Run: `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement the three route handlers.** Each calls `ensureWeek(db, clientDate(req))` first.
- [ ] **Step 4: Run to verify it passes.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: API for the weekly pick, promises and closing the day`

### Task 6: Home check-in

**Files:**
- Modify: `app/(app)/page.tsx`, `components/TaskList.tsx`
- Create: `components/WeekPicker.tsx`, `components/CloseToday.tsx`, `components/NotThisWeek.tsx`
- Test: `tests/home.test.ts`

**Interfaces:**
- Consumes: `ensureWeek`, `listCommitments`, `suggestCommitments`; the Task 5 endpoints through `mutate`.
- Produces: `TaskList` props gain `notDone?: boolean`, which shows a "Not done" button calling `POST /api/goals/{id}/actions` with `{ action: "skip" }`. `WeekPicker({ weekStart, limit, pool: {id,title,estMinutes,checked}[] })` PUTs to `/api/weeks/{weekStart}`.

Home behaviour:
- Call `await ensureWeek(db, today)` right after `generateInstances`.
- **Today** lists only today's commitments, with `notDone`.
- The header line reads `Kept {kept} of {committed} this week · {open} to go`, using live statuses.
- While the week is `provisional`, show `WeekPicker` above Today. The picker shows the chosen tasks' total minutes against the weekly capacity, with the existing "Over by" wording when over. That's shown only, never refused, per the spec. If `autoPicked`, show the auto-pick copy once, until the next week.
- Today's non-committed tasks fold under **Not this week** (`NotThisWeek`), each with a **Make it a promise** button that POSTs to `/api/commitments` and shows the refusal copy on 400.
- A **Close today** button POSTs to `/api/days/{today}/close`.

- [ ] **Step 1: Write the failing test** in `tests/home.test.ts`, following its existing style: Home renders only committed tasks under Today, renders the kept line, and folds the others under "Not this week".
- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run --project unit tests/home.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the components and Home changes.**
- [ ] **Step 4: Run to verify it passes.** Same command. Expected: PASS.
- [ ] **Step 5: Check by hand.** Run `npm run db:local && npm run dev`, then at 375px wide: add 9 day tasks, the picker shows 7 pre-ticked, choosing 8 shows the refusal copy, Not done and Close today work.
- [ ] **Step 6: Commit** `feat: evening check-in with promises, not done and close today`

### Task 7: Review page targets the finished week and adds Choose your N

**Files:**
- Modify: `app/(app)/review/page.tsx`, `components/CarryOrDrop.tsx`

Behaviour:
- With no `?week=`, show the last finished week: the previous week, or the current week if its row has `closed_at`.
- Add a score row, `Kept {kept} of {committed}`, next to the planned/completed numbers.
- Unfinished commitments are listed as **Not kept**, with no Carry/Drop. Carry/Drop stays for non-committed tasks only.
- At the bottom, show `WeekPicker` for the following week. Its limit is the following week's row limit if that row exists; otherwise it is `nextLimit` of the reviewed week's score. Saving calls `chooseCommitments`, which creates a missing row.

- [ ] **Step 1: Write the failing test.** In `tests/db/commitments.test.ts`, choosing for a week that hasn't started yet creates its row with `provisional = 0` and the earned limit:

```ts
it("creates next week's row on save with the earned limit", async () => {
  // current week 2026-12-07: 5 promises, 2 completed so far
  const w = await chooseCommitments(db, "2026-12-14", [n1, n2, n3], "2026-12-13");
  expect(w).toMatchObject({ weekStart: "2026-12-14", limit: 3, provisional: false });
});
```
- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run --project db tests/db/commitments.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement it.** `chooseCommitments` creates a missing future row with `nextLimit` from the current week's live score.
- [ ] **Step 4: Run to verify it passes.** Run: `npm test`. Expected: PASS. Then check by hand that `/review` defaults to last week and shows the score and the picker.
- [ ] **Step 5: Commit** `feat: weekly review shows the score and the next week's pick`

### Task 8: Pattern detectors

**Files:**
- Create: `lib/domain/patterns.ts`
- Test: `tests/domain/patterns.test.ts`

**Interfaces:**
- Consumes: `buildTree`, `pace` from `lib/domain/progress.ts`; `WeekRecord` (below).
- Produces:
  - `interface WeekRecord { weekStart: string; limit: number; committed: number; kept: number; items: { goalId: number | null; title: string; recurrenceId: number | null; kept: boolean }[] }`
  - `type PatternKey = "absent" | "deadline_at_risk" | "goal_hopping" | "open_fronts" | "skipped_routine" | "stalled_goal" | "overcommitting" | "trend"`
  - `interface Fact { key: PatternKey; text: string; numbers: Record<string, number | string> }`, where `text` is one plain sentence such as `"Added 2 goals and finished 0 in the last 28 days."`
  - `detectPatterns(input: { goals: Goal[]; weeks: WeekRecord[]; today: string; lastCheckIn: string | null }): Fact[]`, sorted by the fixed priority
  - `interface ReviewFacts { kind: "week" | "month"; periodStart: string; score: { committed: number; kept: number }; nextLimit: number | null; weekScores: { weekStart: string; committed: number; kept: number }[]; facts: Fact[] }`
  - `weekFacts(...)` and `monthFacts(...)` build `ReviewFacts`; months include only weeks that **start** in the month.

- [ ] **Step 1: Write the failing tests.** Write one test per detector that fires, using the Global Constraints thresholds, and one that stays quiet just under each threshold. Also test the priority order (`absent` before `deadline_at_risk` before `goal_hopping`) and that `monthFacts` excludes a week starting on the 29th of the previous month.
- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run --project unit tests/domain/patterns.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `lib/domain/patterns.ts`.** Thresholds are named constants at the top of the file.
- [ ] **Step 4: Run to verify it passes.** Same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: pattern detectors for the honest review`

### Task 9: Writing and storing the review

**Files:**
- Create: `migrations/0010_coach_reviews.sql`, `lib/coach/review.ts`, `lib/db/coachReviews.ts`
- Test: `tests/coach/review.test.ts` (add `tests/coach/**` to the `unit` project in `vitest.config.ts`), `tests/db/coachReviews.test.ts`

**Interfaces:**
- Consumes: `ReviewFacts`.
- Produces:
  - `interface CoachReview { kind: "week" | "month"; periodStart: string; headline: string; body: string; order: string; source: "ai" | "template"; createdAt: string }`
  - `templateReview(f: ReviewFacts): Omit<CoachReview, "source" | "createdAt" | "kind" | "periodStart">`. The headline is `"Week of {range}. Kept {kept} of {committed}."` (month: `"{Month}. Kept {kept} of {committed}."`), the body joins up to the first 3 fact texts, and the order comes from the top fact.
  - `writeReview(f: ReviewFacts, apiKey: string | undefined, client?: Anthropic): Promise<{ headline; body; order; source }>`. It follows `lib/roadmap/generate.ts`: `claude-opus-5-5`, `effort: "low"`, `max_tokens: 2000`, JSON schema `{ headline, body, order }`. It falls back to `templateReview` on a missing key, `stop_reason === "refusal"`, a JSON parse failure, or any `Anthropic.APIError`.
  - `getOrCreateReview(db, f: ReviewFacts, apiKey): Promise<CoachReview>`. It inserts once (`PRIMARY KEY (kind, period_start)`, `INSERT OR IGNORE`, then reads back) and never rewrites.

Prompt rules (system prompt, fixed text so it caches): state only the facts in the JSON; lead with the first fact; 2 to 5 short blunt sentences; no insults, no praise, no therapy words; `order` is one concrete checkable instruction for the next period. Include her approved sample from the spec as the one example.

- [ ] **Step 1: Write the failing tests.** Use a fake client object whose `messages.create` returns `{ stop_reason: "refusal" }`, then text `"not json"`, then throws `new Anthropic.RateLimitError(...)`; each yields `source: "template"`. A well-formed response yields `source: "ai"`. With no key, the client is not called. In the db test, `getOrCreateReview` called twice returns the first stored row unchanged.
- [ ] **Step 2: Run to verify it fails.** Run: `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement the migration, `lib/coach/review.ts` and `lib/db/coachReviews.ts`.**
- [ ] **Step 4: Run to verify it passes.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: honest weekly and monthly review with template fallback`

### Task 10: Show the reviews

**Files:**
- Modify: `app/(app)/review/page.tsx`, `app/(app)/page.tsx`, `app/(app)/history/page.tsx`
- Create: `components/CoachReviewCard.tsx`, `lib/server/coach.ts`

**Interfaces:**
- Consumes: `listClosedWeeks`, `detectPatterns`, `weekFacts`, `monthFacts`, `getOrCreateReview`; the key read as `getCloudflareContext().env.ANTHROPIC_API_KEY`, like `app/api/roadmap/route.ts`.
- Produces: `latestReviews(db, today): Promise<{ week: CoachReview | null; month: CoachReview | null }>` in `lib/server/coach.ts`. It creates the review for the last closed week, and for the last finished month if it has any closed week.

Behaviour:
- The review page shows the month card (if any), then the week card, at the top.
- Home shows the week card until the following week's pick is confirmed (`provisional = 0` and not `autoPicked`, or the user saved).
- History lists past reviews, newest first.
- The card shows the headline in bold, then the body, then the order in bold, matching the spec sample.

- [ ] **Step 1: Write the failing test.** In `tests/home.test.ts`, Home renders the coach card's headline and order when a closed week exists.
- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run --project unit tests/home.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `lib/server/coach.ts`, the card and the three page changes.**
- [ ] **Step 4: Run to verify it passes.** Run: `npm test`. Expected: PASS. Check by hand locally: the template review shows, since there's no remote AI locally.
- [ ] **Step 5: Commit** `feat: coach review cards on Home, Review and History`

### Task 11: Ship

- [ ] **Step 1: Run the full check.** Run: `npm test && npx tsc --noEmit && npm run build`. Expected: all pass, no type errors.
- [ ] **Step 2: Apply the migrations to the live database.** Run: `npm run db:remote`. Expected: `0009_commitments.sql` and `0010_coach_reviews.sql` applied.
- [ ] **Step 3: Deploy.** Run `npx opennextjs-cloudflare build`, then `OPEN_NEXT_DEPLOY=true node_modules/.bin/wrangler deploy`. Expected: a deployed version id.
- [ ] **Step 4: Check that the `ANTHROPIC_API_KEY` secret exists.** Run: `npx wrangler secret list`. If it's missing, ask Himani to run `npx wrangler secret put ANTHROPIC_API_KEY` herself.
- [ ] **Step 5: Ask Himani to check on her phone:** the picker appears with 7 pre-ticked, and a task ticks done and marks not done.
