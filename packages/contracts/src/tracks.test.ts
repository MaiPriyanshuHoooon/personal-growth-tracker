import { describe, expect, it } from "vitest";
import { TrackCreate, TrackUpdate } from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const valid = { name: "Rust course", template: "course", color: "azure" };

describe("TrackCreate", () => {
  it.each<Row>([
    ["minimal valid input", valid, true],
    ["name at 80 chars", { ...valid, name: "a".repeat(80) }, true],
    ["valid parentId", { ...valid, parentId: "00000000-0000-4000-8000-000000000000" }, true],
    ...(["course", "skill", "habit", "project", "reading", "blank"] as const).map(
      (template) => [`template ${template}`, { ...valid, template }, true] satisfies Row,
    ),
    ...(["azure", "spruce", "ember", "violet", "crimson"] as const).map(
      (color) => [`color ${color}`, { ...valid, color }, true] satisfies Row,
    ),
    ["empty name", { ...valid, name: "" }, false],
    ["whitespace-only name", { ...valid, name: "   " }, false],
    ["name over 80 chars", { ...valid, name: "a".repeat(81) }, false],
    ["missing name", { template: "course", color: "azure" }, false],
    ["bad template", { ...valid, template: "diet" }, false],
    ["missing template", { name: "x", color: "azure" }, false],
    ["bad color", { ...valid, color: "pink" }, false],
    ["raw hex color", { ...valid, color: "#ff0000" }, false],
    ["non-uuid parentId", { ...valid, parentId: "abc" }, false],
  ])("%s: %j -> valid %s", (_label, input, ok) => {
    expect(TrackCreate.safeParse(input).success).toBe(ok);
  });
});

describe("TrackUpdate", () => {
  it.each<Row>([
    ["name only", { name: "Renamed" }, true],
    ["color only", { color: "violet" }, true],
    ["clear parent", { parentId: null }, true],
    ["empty name", { name: "" }, false],
    ["name over 80 chars", { name: "a".repeat(81) }, false],
    ["bad color", { color: "pink" }, false],
  ])("%s: %j -> valid %s", (_label, input, ok) => {
    expect(TrackUpdate.safeParse(input).success).toBe(ok);
  });
});
