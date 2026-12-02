import { describe, expect, it } from "vitest";
import { AccountDelete, ExportResponse } from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const AT = "2026-11-30T04:00:00.000Z";

const SECTIONS = [
  "tracks",
  "metrics",
  "tasks",
  "restDays",
  "plans",
  "phases",
  "weeks",
  "cards",
  "reviewLogs",
  "gaps",
  "interviews",
  "interviewMessages",
  "proposals",
  "agentRuns",
  "coachMessages",
  "applications",
  "conversations",
  "chatMessages",
] as const;

const emptyExport = () => ({
  exportedAt: AT,
  user: { email: "owner@example.com", name: "owner", createdAt: AT },
  ...Object.fromEntries(SECTIONS.map((section) => [section, []])),
  guitar: { exercises: [], tempoLogs: [], repertoire: [], sessions: [] },
});

describe("AccountDelete", () => {
  it.each<Row>([
    ["an email", { confirm: "owner@example.com" }, true],
    ["empty confirm", { confirm: "" }, false],
    ["missing confirm", {}, false],
    ["numeric confirm", { confirm: 5 }, false],
    ["null confirm", { confirm: null }, false],
    ["321-char confirm", { confirm: "a".repeat(321) }, false],
    ["not an object", "owner@example.com", false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(AccountDelete.safeParse(input).success).toBe(ok);
  });
});

describe("ExportResponse", () => {
  it("accepts an export with every section empty", () => {
    expect(ExportResponse.safeParse(emptyExport()).success).toBe(true);
  });

  it("coerces exportedAt to a Date", () => {
    expect(ExportResponse.parse(emptyExport()).exportedAt).toEqual(new Date(AT));
  });

  it.each([...SECTIONS, "user", "guitar", "exportedAt"])("rejects an export missing %s", (section) => {
    const input: Record<string, unknown> = emptyExport();
    delete input[section];
    expect(ExportResponse.safeParse(input).success).toBe(false);
  });

  it.each(["password", "passwordHash", "id", "twoFactorEnabled"])("strips %s from the exported user", (key) => {
    const parsed = ExportResponse.parse({ ...emptyExport(), user: { ...emptyExport().user, [key]: "leak" } });
    expect(parsed.user).toEqual({ email: "owner@example.com", name: "owner", createdAt: new Date(AT) });
  });
});
