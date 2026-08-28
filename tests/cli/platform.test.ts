import { describe, it, expect } from "vitest";
import { parsePlatform } from "../../src/cli/index.js";

describe("parsePlatform (--platform validation for zapp build/submit/status)", () => {
  it("defaults to ios when no value is given", () => {
    expect(parsePlatform(undefined)).toBe("ios");
  });

  it("accepts ios", () => {
    expect(parsePlatform("ios")).toBe("ios");
  });

  it("accepts android", () => {
    expect(parsePlatform("android")).toBe("android");
  });

  it("rejects a typo instead of silently falling back to ios", () => {
    expect(parsePlatform("andriod")).toBeNull();
  });

  it("rejects wrong casing instead of silently falling back to ios", () => {
    expect(parsePlatform("Android")).toBeNull();
  });

  it("rejects an unrelated value instead of silently falling back to ios", () => {
    expect(parsePlatform("windows")).toBeNull();
  });
});
