import { describe, expect, it } from "vitest";
import { dayLabel } from "./dates";

describe("dayLabel", () => {
  it.each([
    ["2026-11-30", "Mon 30 Nov"],
    ["2026-12-01", "Tue 1 Dec"],
    ["2026-12-02", "Wed 2 Dec"],
    ["2027-01-03", "Sun 3 Jan"],
    ["2027-07-25", "Sun 25 Jul"],
    ["2028-02-29", "Tue 29 Feb"],
  ])("%s reads %s", (isoDate, label) => {
    expect(dayLabel(isoDate)).toBe(label);
  });
});
