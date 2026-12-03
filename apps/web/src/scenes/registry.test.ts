import { describe, expect, it } from "vitest";
import { sceneNames } from "../lib/theme";
import { loaderFor, resolveScene } from "./registry";

const someDay = new Date("2026-12-02T06:00:00Z");
const worlds = ["autumn", "ocean", "aurora", "sakura"] as const;
const removed = ["seasonal", "winter", "monsoon", "cosmos", "spring"] as const;
const worldFiles = Object.keys(import.meta.glob("./worlds/*.ts"));

describe("scene registry", () => {
  it("picker order is calm, then the four worlds", () => {
    expect(sceneNames).toEqual(["calm", ...worlds]);
  });

  it.each(sceneNames.filter((scene) => scene !== "calm"))("%s has a lazy loader", (scene) => {
    expect(typeof loaderFor(scene, someDay)).toBe("function");
  });

  it.each([
    ["sakura", true],
    ["autumn", false],
    ["ocean", false],
    ["aurora", false],
  ] as const)("%s ships a photo backdrop: %s", async (scene, hasPhoto) => {
    const world = await loaderFor(scene, someDay)?.();
    expect(typeof world?.photo === "string" && world.photo.length > 0).toBe(hasPhoto);
  });

  it("calm has no loader and resolves to nothing", () => {
    expect(loaderFor("calm", someDay)).toBeNull();
    expect(resolveScene("calm", someDay)).toBeNull();
  });

  it.each(worlds)("%s resolves to itself on any date", (scene) => {
    expect(resolveScene(scene, someDay)).toBe(scene);
    expect(resolveScene(scene, new Date("2026-07-15T06:00:00Z"))).toBe(scene);
  });

  it.each(worlds)("the %s world file exists", (scene) => {
    expect(worldFiles).toContain(`./worlds/${scene}.ts`);
  });

  it.each(removed)("the removed %s scene has no world file", (scene) => {
    expect(worldFiles).not.toContain(`./worlds/${scene}.ts`);
    expect(sceneNames).not.toContain(scene);
  });
});
