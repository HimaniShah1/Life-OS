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
