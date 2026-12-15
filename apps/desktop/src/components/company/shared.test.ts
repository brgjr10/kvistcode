import { describe, expect, it } from "vitest";
import { parseToolOverrides, repoDescription, repoIdentifier, repoIsPrivate, slugify } from "./shared";

describe("company shared helpers", () => {
  it("slugifies department names", () => {
    expect(slugify("  Frontend Team! ")).toBe("frontend-team");
    expect(slugify("   ")).toBe("department");
  });

  it("parses record tool overrides defensively", () => {
    expect(parseToolOverrides({ read: true, write: false })).toEqual([
      { name: "read", enabled: true },
      { name: "write", enabled: false },
    ]);
    expect(parseToolOverrides({ deploy: { enabled: false }, lint: { disabled: true } })).toEqual([
      { name: "deploy", enabled: false },
      { name: "lint", enabled: false },
    ]);
    expect(parseToolOverrides(null)).toEqual([]);
    expect(parseToolOverrides(undefined)).toEqual([]);
  });

  it("parses array tool overrides defensively", () => {
    expect(parseToolOverrides(["read", { name: "write", enabled: false }, { tool: "deploy" }])).toEqual([
      { name: "read", enabled: true },
      { name: "write", enabled: false },
      { name: "deploy", enabled: true },
    ]);
  });

  it("reads repo fields defensively", () => {
    const repo = { full_name: "acme/app", description: "App", private: true };
    expect(repoIdentifier(repo)).toBe("acme/app");
    expect(repoDescription(repo)).toBe("App");
    expect(repoIsPrivate(repo)).toBe(true);
    expect(repoIdentifier({ nameWithOwner: "org/repo", name: "repo" })).toBe("org/repo");
    expect(repoIdentifier({})).toBe("");
  });
});
