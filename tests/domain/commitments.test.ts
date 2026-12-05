import { describe, expect, it } from "vitest";
import { FIRST_LIMIT, autoPickMessage, isKept, nextLimit, refusalMessage, score } from "@/lib/domain/commitments";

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

describe("copy", () => {
  it("uses the exact refusal copy", () => expect(refusalMessage(5)).toBe("You've earned 5 this week. Finish them to unlock more."));
  it("uses the exact auto-pick copy", () => expect(autoPickMessage(5)).toBe("You didn't choose, so I picked your 5."));
});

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
  it("prefers a goal that is behind pace when deadlines tie", () => {
    const behind = goal({ id: 300, horizon: "month", startDate: "2026-12-01", endDate: "2026-12-31" });
    const fine = goal({ id: 400, horizon: "month", startDate: "2026-12-01", endDate: "2026-12-31" });
    const fineDone = goal({ id: 41, horizon: "day", parentId: 400, status: "completed", current: 1, startDate: "2026-12-02", endDate: "2026-12-02" });
    const x = goal({ id: 30, horizon: "day", parentId: 300, startDate: "2026-12-08", endDate: "2026-12-08" });
    const y = goal({ id: 40, horizon: "day", parentId: 400, startDate: "2026-12-08", endDate: "2026-12-08" });
    expect(suggestCommitments([y, x], [behind, fine, fineDone, x, y], 1, "2026-12-15")).toEqual([30]);
  });
  it("skips closed tasks", () => {
    const t = goal({ id: 9, horizon: "day", status: "completed", endDate: "2026-12-08" });
    expect(suggestCommitments([t], [t], 5, "2026-12-07")).toEqual([]);
  });
});
