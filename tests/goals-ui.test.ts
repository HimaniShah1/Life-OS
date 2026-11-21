import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import PaceBadge from "@/components/PaceBadge";
import { defaultDates } from "@/lib/domain/quickadd";
import { gapSentence, paceLabel } from "@/lib/domain/progress";
import { buildTree } from "@/lib/domain/progress";
import { childHorizon, nextAction } from "@/lib/domain/tasks";
import { goal } from "./domain/helpers";

describe("PaceBadge", () => {
  it("PaceBadge shows Behind when more than 10 points down, On track inside", () => {
    expect(renderToStaticMarkup(createElement(PaceBadge, { status: "behind", delta: -0.12 }))).toContain("Behind by 12%");
    expect(paceLabel("on-track", -0.07)).toBe("On track");
    expect(paceLabel("ahead", 0.25)).toBe("Ahead by 25%");
  });
});

describe("quick add defaults", () => {
  it("quick add with only a title creates a goal with the horizon's default dates", () => {
    expect(defaultDates("day", "2026-11-21")).toEqual({ startDate: "2026-11-21", endDate: "2026-11-21" });
    expect(defaultDates("week", "2026-11-21")).toEqual({ startDate: "2026-11-16", endDate: "2026-11-22" });
    expect(defaultDates("month", "2026-02-10")).toEqual({ startDate: "2026-02-01", endDate: "2026-02-28" });
    expect(defaultDates("year", "2026-11-21")).toEqual({ startDate: "2026-01-01", endDate: "2026-12-31" });
  });
});

describe("goal detail copy", () => {
  it('goal detail states the gap in plain words', () => {
    expect(gapSentence("behind", -0.07)).toBe("You are 7 percentage points behind where you should be.");
    expect(gapSentence("behind", -0.01)).toBe("You are 1 percentage point behind where you should be.");
    expect(gapSentence("ahead", 0.2)).toBe("You are 20 percentage points ahead of where you should be.");
    expect(gapSentence("on-track", 0)).toBe("You are right where you should be.");
  });
  it("copy has no guilt words and no em dash", () => {
    const all = [gapSentence("behind", -0.3), gapSentence("overdue", -0.3), paceLabel("behind", -0.3)].join(" ");
    expect(all).not.toMatch(/—|fail|lazy|shame|should have/i);
  });
});

describe("next action and milestones", () => {
  const tree = () =>
    buildTree([
      goal({ id: 1, horizon: "year" }),
      goal({ id: 2, parentId: 1, current: 1 }),
      goal({ id: 3, parentId: 1, horizon: "month" }),
      goal({ id: 4, parentId: 3, current: 1 }),
      goal({ id: 5, parentId: 3 }),
    ])[0];
  it("finds the first unfinished leaf depth first", () => {
    expect(nextAction(tree())?.id).toBe(5);
  });
  it("is null when everything is done or there are no children", () => {
    expect(nextAction(buildTree([goal({ id: 9 })])[0])).toBeNull();
  });
  it("milestones sit one horizon below", () => {
    expect(childHorizon("year")).toBe("month");
    expect(childHorizon("week")).toBe("day");
    expect(childHorizon("day")).toBe("day");
  });
});
