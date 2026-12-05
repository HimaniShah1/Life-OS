# Promises are weekly goals

Approved in conversation, 2026-12-05. Replaces the "promise = day task" rule from
`2026-12-05-earned-capacity-honest-review-design.md`. Everything else in that design stands.

## Why
Himani's problem is spreading across several projects in one week and finishing none. The limit must count
*goals she takes on*, not sessions. Gym and tennis are regular life: they can't be bundled into "10 tasks".

## Rules
- A **promise** is a week-horizon goal for that week, with a finish line reachable by Sunday. Kept = the goal is
  completed with its completion dated on or before the week's last day (same freeze rule as before).
- **Routines** (recurring day tasks: gym, tennis, check-in) are never promises and never count toward the limit.
  Each instance shows on its day; "Close today" marks today's open routine instances as not done.
- **Day tasks** under a goal are its steps, not promises.
- **No limit until there is data.** The first week has no limit (stored as `task_limit = 0`, meaning "not known
  yet"). From week 2 the existing rule applies to the last week with promises: kept/committed ≥ 0.8 →
  max(committed+1, round(committed×1.15)); otherwise max(1, kept+1). A week with no promises keeps the previous
  limit (0 stays 0).
- The picker, the provisional pick, auto-lock, locks and review keep working, pointed at week goals.
- **Skipped routine** detector reads routine instances directly: fires when a routine kept under half its
  sessions in each of the last 3 closed weeks.

## Non-goals
- Typing a week in plain words and having it sorted into goals (later, if typing goals in turns out painful).
- Changing the live site. This round is local only.

## Approaches
1. Reuse `week_commitments.goal_id`, pointing at week goals; `0` = no limit. Chosen: no schema change, all the
   week machinery (close, credit late keep, raise limit, locks) already works on any goal id.
2. A nullable `task_limit` (table rebuild). Cleaner meaning, but a D1 table rebuild for one sentinel.
3. A separate "focus goals" table. Duplicates the week machinery.

## First week (Dec 7–13), set up from a wiped local database
Promises: Resume updated (Career) · DSA 20 problems (Career) · Weigh 68 kg on Sunday (Health) ·
Draft 4 LinkedIn posts (Career) · Finish Life OS: goal promises built, used every evening, deployed Sunday (Life).
Long-term: 58 kg (Health), a better-paying job (Career).
Routines: Gym Mon–Fri · Tennis Mon–Fri (my call, she moves days) · Evening check-in daily.
