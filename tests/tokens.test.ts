import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8").toLowerCase();

describe("design tokens", () => {
  it.each([
    ["background", "#f9f5ef"],
    ["surface", "#ffffff"],
    ["text", "#0f0f0f"],
    ["muted", "#6b6b6b"],
    ["border", "#e5e0d9"],
    ["ahead", "#16a34a"],
    ["behind", "#dc2626"],
    ["info", "#2563eb"],
  ])("defines %s as %s", (_name, hex) => {
    expect(css).toContain(hex);
  });

  it("has no dark mode", () => {
    expect(css).not.toContain("prefers-color-scheme");
  });
});
