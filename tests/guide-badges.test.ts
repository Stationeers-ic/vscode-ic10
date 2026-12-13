import { describe, expect, it } from "bun:test";
import { isBadgeActive } from "../src/guide/GuideBadge";

describe("Guide badges", () => {
  it("stays visible through the expiration date", () => {
    expect(isBadgeActive("2027-03-13", new Date("2027-03-13T00:00:00.000Z"))).toBe(true);
    expect(isBadgeActive("2027-03-13", new Date("2027-03-13T23:59:59.999Z"))).toBe(true);
  });

  it("is omitted after the expiration date", () => {
    expect(isBadgeActive("2027-03-13", new Date("2027-03-14T00:00:00.000Z"))).toBe(false);
  });

  it("rejects invalid expiration dates", () => {
    expect(isBadgeActive("not-a-date", new Date("2026-12-13T00:00:00.000Z"))).toBe(false);
  });
});
