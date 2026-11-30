import { describe, expect, it } from "vitest";
import { METRIC_TYPES, MetricCreate, MetricDefinition, TrackCreate, TrackUpdate } from "./index";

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

describe("METRIC_TYPES", () => {
  it("lists the six metric types in order", () => {
    expect(METRIC_TYPES).toEqual(["number", "duration", "count", "boolean", "text", "rating"]);
  });
});

const validMetric = { label: "Deep work", type: "duration", unit: "minutes" };

describe("MetricCreate", () => {
  it.each<Row>([
    ["label, type and unit", validMetric, true],
    ["no unit", { label: "Mood", type: "rating" }, true],
    ["empty unit", { ...validMetric, unit: "" }, true],
    ["label at 40 chars", { ...validMetric, label: "a".repeat(40) }, true],
    ["unit at 16 chars", { ...validMetric, unit: "u".repeat(16) }, true],
    ...(["number", "duration", "count", "boolean", "text", "rating"] as const).map(
      (type) => [`type ${type}`, { ...validMetric, type }, true] satisfies Row,
    ),
    ["empty label", { ...validMetric, label: "" }, false],
    ["whitespace-only label", { ...validMetric, label: "   " }, false],
    ["label over 40 chars", { ...validMetric, label: "a".repeat(41) }, false],
    ["unit over 16 chars", { ...validMetric, unit: "u".repeat(17) }, false],
    ["bad type", { ...validMetric, type: "percent" }, false],
    ["missing type", { label: "Deep work" }, false],
    ["missing label", { type: "count" }, false],
  ])("%s: %j -> valid %s", (_label, input, ok) => {
    expect(MetricCreate.safeParse(input).success).toBe(ok);
  });

  it("trims the label", () => {
    expect(MetricCreate.parse({ ...validMetric, label: "  Deep work  " }).label).toBe("Deep work");
  });
});

describe("MetricDefinition", () => {
  const definition = {
    id: "00000000-0000-4000-8000-000000000001",
    trackId: "00000000-0000-4000-8000-000000000002",
    key: "deep-work",
    label: "Deep work",
    type: "duration",
    unit: "minutes",
  };

  it.each<Row>([
    ["full definition", definition, true],
    ["null unit", { ...definition, unit: null }, true],
    ["bad type", { ...definition, type: "percent" }, false],
    ["missing label", { ...definition, label: undefined }, false],
    ["non-uuid trackId", { ...definition, trackId: "abc" }, false],
  ])("%s: %j -> valid %s", (_label, input, ok) => {
    expect(MetricDefinition.safeParse(input).success).toBe(ok);
  });
});
