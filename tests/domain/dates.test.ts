import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { addDays, daysBetween, monthRange, weekEnd, weekStart, yearRange } from "@/lib/domain/dates";

describe("dates", () => {
  it("weekStart returns Monday", () => {
    expect(weekStart("2026-11-21")).toBe("2026-11-16"); // Saturday
    expect(weekStart("2026-11-22")).toBe("2026-11-16"); // Sunday
    expect(weekStart("2026-11-16")).toBe("2026-11-16"); // Monday
    expect(weekEnd("2026-11-18")).toBe("2026-11-22");
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("daysBetween is signed whole days", () => {
    expect(daysBetween("2026-01-01", "2026-01-10")).toBe(9);
    expect(daysBetween("2026-01-10", "2026-01-01")).toBe(-9);
  });

  it("month and year ranges", () => {
    expect(monthRange("2028-02-10")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
    expect(yearRange("2026-06-01")).toEqual({ start: "2026-01-01", end: "2026-12-31" });
  });

  it.each(["Pacific/Auckland", "America/Los_Angeles"])(
    "date helpers do not use the system timezone (%s)",
    (tz) => {
      // DST edges: NZ springs forward 2026-09-27, LA falls back 2026-11-01.
      const script = `
        import { addDays, daysBetween, weekStart } from "./lib/domain/dates.ts";
        console.log(JSON.stringify([
          addDays("2026-09-26", 1), addDays("2026-10-31", 2),
          daysBetween("2026-09-26", "2026-09-28"), daysBetween("2026-10-31", "2026-11-02"),
          weekStart("2026-11-01"),
        ]));`;
      const out = execFileSync("npx", ["tsx", "--input-type=module", "-e", script], {
        env: { ...process.env, TZ: tz },
        encoding: "utf8",
      });
      expect(JSON.parse(out.trim().split("\n").pop()!)).toEqual([
        "2026-09-27", "2026-11-02", 2, 2, "2026-10-26",
      ]);
    },
    30000,
  );
});
