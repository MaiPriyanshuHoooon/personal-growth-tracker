import { describe, expect, it } from "vitest";
import { RescheduleRequest } from "./index";

describe("RescheduleRequest", () => {
  it.each<[label: string, input: unknown, ok: boolean]>([
    ["no body", undefined, true],
    ["empty object", {}, true],
    ["a valid date", { date: "2026-12-01" }, true],
    ["an invalid date", { date: "2026-02-30" }, false],
    ["a date in the wrong format", { date: "01-12-2026" }, false],
    ["an array", ["2026-12-01"], false],
    ["a string", "2026-12-01", false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(RescheduleRequest.safeParse(input).success).toBe(ok);
  });
});
