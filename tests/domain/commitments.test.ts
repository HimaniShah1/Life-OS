import { describe, expect, it } from "vitest";
import { NO_LIMIT, autoPickMessage, hasRoom, isKept, nextLimit, refusalMessage, score } from "@/lib/domain/commitments";

describe("nextLimit", () => {
  it("has no limit before there is any data", () => expect(nextLimit(null)).toBe(NO_LIMIT));
  it("stays unlimited after a week with no promises", () => expect(nextLimit({ committed: 0, kept: 0, limit: NO_LIMIT })).toBe(NO_LIMIT));
  it("the first week's result sets the second week's limit", () => expect(nextLimit({ committed: 5, kept: 2, limit: NO_LIMIT })).toBe(3));
  it("shrinks to kept + 1 below 80%", () => expect(nextLimit({ committed: 10, kept: 4, limit: 10 })).toBe(5));
  it("never goes below 1", () => expect(nextLimit({ committed: 5, kept: 0, limit: 5 })).toBe(1));
  it("grows by at least one at 80% or more", () => {
    expect(nextLimit({ committed: 5, kept: 5, limit: 5 })).toBe(6);
    expect(nextLimit({ committed: 5, kept: 4, limit: 5 })).toBe(6);
    expect(nextLimit({ committed: 20, kept: 20, limit: 20 })).toBe(23);
  });
  it("keeps the limit when nothing was committed", () => expect(nextLimit({ committed: 0, kept: 0, limit: 6 })).toBe(6));
});

describe("hasRoom", () => {
  it("always has room with no limit", () => expect(hasRoom(NO_LIMIT, 50)).toBe(true));
  it("has room only below the limit", () => {
    expect(hasRoom(3, 2)).toBe(true);
    expect(hasRoom(3, 3)).toBe(false);
  });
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

const wk = (id: number, over = {}) => goal({ id, horizon: "week", startDate: "2026-12-07", endDate: "2026-12-13", ...over });

describe("suggestCommitments", () => {
  it("picks week goals, nearest long-term deadline first, and stops at the limit", () => {
    const trek = goal({ id: 100, horizon: "month", endDate: "2026-12-28" });
    const read = goal({ id: 200, horizon: "year", endDate: "2026-12-31" });
    const a = wk(1, { parentId: 200 });
    const b = wk(2, { parentId: 100 });
    const c = wk(3);
    const all = [trek, read, a, b, c];
    expect(suggestCommitments([a, b, c], all, 2, "2026-12-07")).toEqual([2, 1]);
  });
  it("picks every open week goal when there is no limit", () => {
    const a = wk(1), b = wk(2), c = wk(3, { status: "completed" });
    expect(suggestCommitments([a, b, c], [a, b, c], NO_LIMIT, "2026-12-07")).toEqual([1, 2]);
  });
  it("never picks a day task or a routine session", () => {
    const t = goal({ id: 5, horizon: "day", startDate: "2026-12-08", endDate: "2026-12-08" });
    expect(suggestCommitments([t], [t], NO_LIMIT, "2026-12-07")).toEqual([]);
  });
  it("prefers a goal that is behind pace when deadlines tie", () => {
    const behind = goal({ id: 300, horizon: "month", startDate: "2026-12-01", endDate: "2026-12-31" });
    const fine = goal({ id: 400, horizon: "month", startDate: "2026-12-01", endDate: "2026-12-31" });
    const fineDone = goal({ id: 41, horizon: "day", parentId: 400, status: "completed", current: 1, startDate: "2026-12-02", endDate: "2026-12-02" });
    const x = wk(30, { parentId: 300 });
    const y = wk(40, { parentId: 400 });
    expect(suggestCommitments([y, x], [behind, fine, fineDone, x, y], 1, "2026-12-15")).toEqual([30]);
  });
  it("skips closed tasks", () => {
    const t = wk(9, { status: "completed" });
    expect(suggestCommitments([t], [t], 5, "2026-12-07")).toEqual([]);
  });
});
