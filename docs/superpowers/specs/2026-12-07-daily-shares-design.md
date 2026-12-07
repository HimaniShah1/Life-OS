# Daily shares of weekly goals

**Why:** she adds a goal once; the app, not her, works out what today needs.

**Rules**
- A weekly goal with a number to divide (target over 1) gets a share under Today: what is left, over the days left, rounded up.
- A missed day spreads over the days that remain, and the row says how many are left over.
- The share is fixed for the day. Ticking it adds it to the weekly goal; unticking returns the count to where the day started.
- The promise is still the weekly goal. Shares are steps, never promises.

**Approaches considered**
- Real day tasks under the weekly goal: rejected, a parent's progress is computed from its children, so it would break.
- Shares computed on the fly, storing only each day's starting count (`day_starts`): chosen.

**Not covered:** goals without a number (they need steps), month and year goals.
