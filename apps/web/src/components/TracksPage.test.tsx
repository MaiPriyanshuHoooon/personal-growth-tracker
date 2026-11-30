import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TracksPage } from "./TracksPage";
import { callsTo, json, problem, requestOf, stubFetch, trackJson } from "../lib/fetch-stub.fixture";

const templates = [
  ["course", "Course"],
  ["skill", "Skill"],
  ["habit", "Habit"],
  ["project", "Project"],
  ["reading", "Reading"],
  ["blank", "Blank"],
] as const;
const colors = ["Azure", "Spruce", "Ember", "Violet", "Crimson"];
const exact = (name: string) => new RegExp(`^${name}$`, "i");

const form = () => within(screen.getByRole("form", { name: "New track" }));
const colorGroup = () => within(form().getByRole("group", { name: "Color" }));
const nameInput = () => form().getByLabelText("Name") as HTMLInputElement;

const DSA_ID = "11111111-1111-4111-8111-111111111111";
const GUITAR_ID = "33333333-3333-4333-8333-333333333333";
const twoTracks = () => json([trackJson(), trackJson({ id: GUITAR_ID, name: "Guitar", template: "habit", color: "ember" })]);
const rowOf = (name: string) =>
  within(screen.getByRole("list", { name: "Tracks" }))
    .getAllByRole("listitem")
    .find((item) => within(item).queryByText(name)) as HTMLElement;
const rowButton = (name: string, action: string) =>
  within(rowOf(name)).getByRole("button", { name: new RegExp(`^${action}( ${name})?$`, "i") });
const editForm = () => within(screen.getByRole("form", { name: "Edit track" }));
const editNameInput = () => editForm().getByLabelText("Name") as HTMLInputElement;

const renderTracks = async (routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({ "GET /api/tracks": twoTracks, ...routes });
  render(<TracksPage />);
  await screen.findByRole("list", { name: "Tracks" });
  return fetchMock;
};

const renderEmpty = async () => {
  const fetchMock = stubFetch({ "GET /api/tracks": () => json([]) });
  render(<TracksPage />);
  await screen.findByText(/no tracks yet/i);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TracksPage", () => {
  it("lists tracks with their name and template", async () => {
    stubFetch({
      "GET /api/tracks": () =>
        json([trackJson(), trackJson({ id: "33333333-3333-4333-8333-333333333333", name: "Guitar", template: "habit", color: "ember" })]),
    });
    render(<TracksPage />);
    expect(screen.getByRole("heading", { name: "Tracks" })).toBeDefined();
    const list = await screen.findByRole("list", { name: "Tracks" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    [
      ["DSA", "Course"],
      ["Guitar", "Habit"],
    ].forEach(([name, template], i) => {
      expect(within(items[i] as HTMLElement).getByText(name as string)).toBeDefined();
      expect(within(items[i] as HTMLElement).getByText(exact(template as string))).toBeDefined();
    });
  });

  it.each([
    ["no tracks", () => json([]), "status", /no tracks yet/i],
    ["load failure", () => problem(500, "Internal Server Error"), "alert", /load/i],
  ])("%s", async (_label, reply, role, text) => {
    stubFetch({ "GET /api/tracks": reply });
    render(<TracksPage />);
    const message = await screen.findByText(text);
    if (role === "alert") expect(message.closest('[role="alert"], [aria-live]')).not.toBeNull();
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it.each(templates)("template select offers %s", async (value, label) => {
    await renderEmpty();
    const option = within(form().getByRole("combobox", { name: "Template" })).getByRole("option", { name: label }) as HTMLOptionElement;
    expect(option.value).toBe(value);
  });

  it("template select offers exactly the six templates", async () => {
    await renderEmpty();
    expect(within(form().getByRole("combobox", { name: "Template" })).getAllByRole("option")).toHaveLength(templates.length);
  });

  it.each(colors)("color picker offers %s by name", async (name) => {
    await renderEmpty();
    expect(colorGroup().getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it("color picker has five swatches with exactly one chosen", async () => {
    await renderEmpty();
    const radios = colorGroup().getAllByRole("radio") as HTMLInputElement[];
    expect(radios).toHaveLength(colors.length);
    expect(radios.filter((r) => r.checked)).toHaveLength(1);
  });

  it("creates a track and shows it in the list", async () => {
    const fetchMock = stubFetch({
      "GET /api/tracks": () => json([]),
      "POST /api/tracks": () => json(trackJson({ name: "Rust", template: "skill", color: "ember" }), 201),
    });
    render(<TracksPage />);
    await screen.findByText(/no tracks yet/i);
    fireEvent.change(nameInput(), { target: { value: "Rust" } });
    fireEvent.change(form().getByRole("combobox", { name: "Template" }), { target: { value: "skill" } });
    fireEvent.click(colorGroup().getByRole("radio", { name: exact("Ember") }));
    fireEvent.click(form().getByRole("button", { name: "Add track" }));
    const list = await screen.findByRole("list", { name: "Tracks" });
    expect(within(list).getByText("Rust")).toBeDefined();
    expect(within(list).getByText(exact("Skill"))).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/tracks")[0]?.body).toEqual({ name: "Rust", template: "skill", color: "ember" });
    expect(screen.queryByText(/no tracks yet/i)).toBeNull();
    await waitFor(() => expect(nameInput().value).toBe(""));
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
    ["over 80 characters", "x".repeat(81)],
  ])("rejects a %s name inline without calling the api", async (_label, value) => {
    const fetchMock = await renderEmpty();
    fireEvent.change(nameInput(), { target: { value } });
    fireEvent.click(form().getByRole("button", { name: "Add track" }));
    await waitFor(() => expect(nameInput().getAttribute("aria-invalid")).toBe("true"));
    const describedBy = nameInput().getAttribute("aria-describedby") ?? "";
    const error = document.getElementById(describedBy);
    expect(error?.textContent?.trim()).toBeTruthy();
    expect(document.activeElement).toBe(nameInput());
    expect(callsTo(fetchMock, "POST", "/api/tracks")).toHaveLength(0);
  });

  it("clears the inline error once the name is fixed and submitted", async () => {
    stubFetch({
      "GET /api/tracks": () => json([]),
      "POST /api/tracks": () => json(trackJson({ name: "Rust" }), 201),
    });
    render(<TracksPage />);
    await screen.findByText(/no tracks yet/i);
    fireEvent.click(form().getByRole("button", { name: "Add track" }));
    await waitFor(() => expect(nameInput().getAttribute("aria-invalid")).toBe("true"));
    fireEvent.change(nameInput(), { target: { value: "Rust" } });
    fireEvent.click(form().getByRole("button", { name: "Add track" }));
    await screen.findByRole("list", { name: "Tracks" });
    expect(nameInput().getAttribute("aria-invalid")).not.toBe("true");
  });

  it("shows a server failure on create in an alert and keeps the list unchanged", async () => {
    stubFetch({
      "GET /api/tracks": () => json([]),
      "POST /api/tracks": () => problem(400, "Bad Request"),
    });
    render(<TracksPage />);
    await screen.findByText(/no tracks yet/i);
    fireEvent.change(nameInput(), { target: { value: "Rust" } });
    fireEvent.click(form().getByRole("button", { name: "Add track" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.queryByText("Rust")).toBeNull();
  });

  it("edits a track inline and updates the row", async () => {
    const fetchMock = await renderTracks({
      [`PATCH /api/tracks/${DSA_ID}`]: () => json(trackJson({ name: "Algorithms", color: "violet" })),
    });
    fireEvent.click(rowButton("DSA", "Edit"));
    expect(editNameInput().value).toBe("DSA");
    expect((within(editForm().getByRole("group", { name: "Color" })).getByRole("radio", { name: exact("Spruce") }) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(editNameInput(), { target: { value: "Algorithms" } });
    fireEvent.click(within(editForm().getByRole("group", { name: "Color" })).getByRole("radio", { name: exact("Violet") }));
    fireEvent.click(editForm().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "Edit track" })).toBeNull());
    expect(within(rowOf("Algorithms")).getByText(exact("Course"))).toBeDefined();
    expect(screen.queryByText("DSA")).toBeNull();
    expect(screen.getByText("Guitar")).toBeDefined();
    expect(callsTo(fetchMock, "PATCH", `/api/tracks/${DSA_ID}`)[0]?.body).toEqual({ name: "Algorithms", color: "violet" });
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
    ["over 80 characters", "x".repeat(81)],
  ])("rejects a %s name when editing without calling the api", async (_label, value) => {
    const fetchMock = await renderTracks();
    fireEvent.click(rowButton("DSA", "Edit"));
    fireEvent.change(editNameInput(), { target: { value } });
    fireEvent.click(editForm().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(editNameInput().getAttribute("aria-invalid")).toBe("true"));
    const error = document.getElementById(editNameInput().getAttribute("aria-describedby") ?? "");
    expect(error?.textContent?.trim()).toBeTruthy();
    expect(fetchMock.mock.calls.map((c) => requestOf(c as unknown[])).filter((r) => r.method === "PATCH")).toHaveLength(0);
  });

  it.each([
    ["another user's track", () => problem(404, "Not Found")],
    ["server error", () => problem(500, "Internal Server Error")],
  ])("shows an alert and keeps the row when editing fails with %s", async (_label, reply) => {
    await renderTracks({ [`PATCH /api/tracks/${DSA_ID}`]: reply });
    fireEvent.click(rowButton("DSA", "Edit"));
    fireEvent.change(editNameInput(), { target: { value: "Algorithms" } });
    fireEvent.click(editForm().getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(within(screen.getByRole("list", { name: "Tracks" })).queryByText("Algorithms")).toBeNull();
  });

  it("deletes a track only after in-page confirmation and removes the row", async () => {
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal("confirm", confirmSpy);
    const fetchMock = await renderTracks({ [`DELETE /api/tracks/${DSA_ID}`]: () => new Response(null, { status: 204 }) });
    fireEvent.click(rowButton("DSA", "Delete"));
    expect(callsTo(fetchMock, "DELETE", `/api/tracks/${DSA_ID}`)).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Delete track" }));
    await waitFor(() => expect(screen.queryByText("DSA")).toBeNull());
    expect(screen.getByText("Guitar")).toBeDefined();
    expect(callsTo(fetchMock, "DELETE", `/api/tracks/${DSA_ID}`)).toHaveLength(1);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("cancelling the delete confirmation makes no call and keeps the row", async () => {
    const fetchMock = await renderTracks();
    fireEvent.click(rowButton("DSA", "Delete"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Delete track" })).toBeNull());
    expect(rowOf("DSA")).toBeDefined();
    expect(fetchMock.mock.calls.map((c) => requestOf(c as unknown[])).filter((r) => r.method === "DELETE")).toHaveLength(0);
  });

  it.each([
    ["another user's track", () => problem(404, "Not Found")],
    ["server error", () => problem(500, "Internal Server Error")],
  ])("shows an alert and keeps the row when deleting fails with %s", async (_label, reply) => {
    await renderTracks({ [`DELETE /api/tracks/${DSA_ID}`]: reply });
    fireEvent.click(rowButton("DSA", "Delete"));
    fireEvent.click(screen.getByRole("button", { name: "Delete track" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(rowOf("DSA")).toBeDefined();
  });
});
