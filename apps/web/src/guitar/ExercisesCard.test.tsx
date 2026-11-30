import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ExercisesCard } from "./ExercisesCard";
import {
  EXERCISE_ID,
  callsTo,
  exerciseJson,
  json,
  problem,
  stubFetch,
  tempoDetailJson,
  tempoLogJson,
} from "../lib/fetch-stub.fixture";

const OTHER_ID = "11111111-1111-4111-8111-111111111111";
const TEMPO_URL = `/api/guitar/exercises/${EXERCISE_ID}/tempo`;

const renderCard = async (routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({
    "GET /api/guitar/exercises": () => json([exerciseJson()]),
    [`GET ${TEMPO_URL}`]: () => json(tempoDetailJson(exerciseJson(), [tempoLogJson(80, true)], 80, 85)),
    ...routes,
  });
  render(<ExercisesCard />);
  await screen.findByRole("form", { name: "Add exercise" });
  return fetchMock;
};

const addForm = () => within(screen.getByRole("form", { name: "Add exercise" }));
const exercises = () => within(screen.getByRole("list", { name: "Exercises" }));
const tempoForm = (name = "Spider walk") => within(screen.getByRole("form", { name: `Log tempo for ${name}` }));

const fillAdd = (name: string, kind: string, targetBpm: string) => {
  fireEvent.change(addForm().getByLabelText("Name"), { target: { value: name } });
  fireEvent.change(addForm().getByLabelText("Kind"), { target: { value: kind } });
  fireEvent.change(addForm().getByLabelText("Target BPM"), { target: { value: targetBpm } });
  fireEvent.click(addForm().getByRole("button", { name: "Add exercise" }));
};

const fillTempo = (bpm: string, clean: boolean) => {
  fireEvent.change(tempoForm().getByLabelText("BPM"), { target: { value: bpm } });
  const box = tempoForm().getByLabelText("Clean") as HTMLInputElement;
  if (box.checked !== clean) fireEvent.click(box);
  fireEvent.click(tempoForm().getByRole("button", { name: "Log" }));
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ExercisesCard: list", () => {
  it("shows each exercise with its best and suggested BPM", async () => {
    await renderCard();
    const item = within(await exercises().findByRole("listitem"));
    expect(item.getByText("Spider walk")).toBeDefined();
    expect(await item.findByText("Best 80 BPM")).toBeDefined();
    expect(item.getByText("Suggested 85 BPM")).toBeDefined();
  });

  it("shows no numbers before any clean take", async () => {
    await renderCard({ [`GET ${TEMPO_URL}`]: () => json(tempoDetailJson(exerciseJson(), [tempoLogJson(90, false)], null, 85)) });
    const item = within(await exercises().findByRole("listitem"));
    expect(await item.findByText("Suggested 85 BPM")).toBeDefined();
    expect(item.queryByText(/Best \d+ BPM/)).toBeNull();
  });

  it("loads the tempo detail of every exercise", async () => {
    const fetchMock = await renderCard({
      "GET /api/guitar/exercises": () => json([exerciseJson(), exerciseJson({ id: OTHER_ID, name: "Alt picking", kind: "lead" })]),
      [`GET /api/guitar/exercises/${OTHER_ID}/tempo`]: () => json(tempoDetailJson(exerciseJson({ id: OTHER_ID, name: "Alt picking" }), [], null, null)),
    });
    await waitFor(() => expect(exercises().getAllByRole("listitem")).toHaveLength(2));
    await waitFor(() => expect(callsTo(fetchMock, "GET", `/api/guitar/exercises/${OTHER_ID}/tempo`)).toHaveLength(1));
    expect(callsTo(fetchMock, "GET", TEMPO_URL)).toHaveLength(1);
  });
});

describe("ExercisesCard: add", () => {
  it("offers the four kinds", async () => {
    await renderCard();
    const options = within(addForm().getByLabelText("Kind")).getAllByRole("option") as HTMLOptionElement[];
    expect(options.map((o) => o.value)).toEqual(["rhythm", "lead", "chords", "technique"]);
  });

  it("posts the new exercise and lists it", async () => {
    const created = exerciseJson({ id: OTHER_ID, name: "Alt picking", kind: "lead", targetBpm: 160 });
    const fetchMock = await renderCard({
      "POST /api/guitar/exercises": () => json(created, 201),
      [`GET /api/guitar/exercises/${OTHER_ID}/tempo`]: () => json(tempoDetailJson(created)),
    });
    fillAdd("Alt picking", "lead", "160");
    expect(await exercises().findByText("Alt picking")).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/guitar/exercises")[0]).toMatchObject({
      body: { name: "Alt picking", kind: "lead", targetBpm: 160 },
      credentials: "include",
    });
  });

  it.each([
    ["an empty name", "", "120"],
    ["target 19", "Scales", "19"],
    ["target 301", "Scales", "301"],
    ["an empty target", "Scales", ""],
  ])("does not post %s", async (_label, name, target) => {
    const fetchMock = await renderCard();
    fillAdd(name, "rhythm", target);
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/guitar/exercises")).toHaveLength(0));
  });

  it("a failed add shows an alert", async () => {
    await renderCard({ "POST /api/guitar/exercises": () => problem(400, "Bad Request") });
    fillAdd("Scales", "rhythm", "100");
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});

describe("ExercisesCard: tempo log", () => {
  it.each([
    ["a clean take", "90", true],
    ["an unclean take", "95", false],
  ])("posts %s and refreshes best and suggested", async (_label, bpm, clean) => {
    let detail = tempoDetailJson(exerciseJson(), [tempoLogJson(80, true)], 80, 85);
    const fetchMock = await renderCard({
      [`GET ${TEMPO_URL}`]: () => json(detail),
      [`POST ${TEMPO_URL}`]: (body) => {
        detail = tempoDetailJson(exerciseJson(), [tempoLogJson(Number(bpm), clean), tempoLogJson(80, true)], 90, 95);
        return json({ ...tempoLogJson(Number(bpm), clean), ...(body as object) }, 201);
      },
    });
    await screen.findByText("Best 80 BPM");
    fillTempo(bpm, clean);
    await waitFor(() => expect(callsTo(fetchMock, "POST", TEMPO_URL)).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", TEMPO_URL)[0]!.body).toEqual({ bpm: Number(bpm), clean });
    expect(await screen.findByText("Best 90 BPM")).toBeDefined();
    expect(screen.getByText("Suggested 95 BPM")).toBeDefined();
  });

  it.each([
    ["bpm 19", "19"],
    ["bpm 301", "301"],
    ["an empty bpm", ""],
  ])("does not post %s", async (_label, bpm) => {
    const fetchMock = await renderCard();
    await screen.findByText("Best 80 BPM");
    fillTempo(bpm, true);
    await waitFor(() => expect(callsTo(fetchMock, "POST", TEMPO_URL)).toHaveLength(0));
  });
});

describe("ExercisesCard: delete", () => {
  it("deletes the exercise and removes it from the list", async () => {
    const fetchMock = await renderCard({ [`DELETE /api/guitar/exercises/${EXERCISE_ID}`]: () => new Response(null, { status: 204 }) });
    fireEvent.click(await screen.findByRole("button", { name: "Delete Spider walk" }));
    await waitFor(() => expect(screen.queryByText("Spider walk")).toBeNull());
    expect(callsTo(fetchMock, "DELETE", `/api/guitar/exercises/${EXERCISE_ID}`)).toHaveLength(1);
  });

  it("a failed delete shows an alert and keeps the exercise", async () => {
    await renderCard({ [`DELETE /api/guitar/exercises/${EXERCISE_ID}`]: () => problem(404, "Not Found") });
    fireEvent.click(await screen.findByRole("button", { name: "Delete Spider walk" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.getByText("Spider walk")).toBeDefined();
  });
});
