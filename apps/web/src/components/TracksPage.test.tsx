import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TracksPage } from "./TracksPage";
import { METRIC_ID, callsTo, json, metricJson, problem, requestOf, stubFetch, trackJson } from "../lib/fetch-stub.fixture";

const exact = (name: string) => new RegExp(`^${name}$`, "i");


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

const METRICS_URL = `/api/tracks/${DSA_ID}/metrics`;
const LESSONS_ID = "66666666-6666-4666-8666-666666666666";
const dsaMetrics = () =>
  json([metricJson(), metricJson({ id: LESSONS_ID, key: "lessons", label: "Lessons", type: "count", unit: "chapters" })]);
const metricsToggle = (name: string) => rowButton(name, "Metrics");
const metricsOf = (name: string) => within(within(rowOf(name)).getByRole("list", { name: `Metrics for ${name}` }));
const metricForm = (name: string) => within(within(rowOf(name)).getByRole("form", { name: `New metric for ${name}` }));

const openMetrics = async (routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = await renderTracks({ [`GET ${METRICS_URL}`]: dsaMetrics, ...routes });
  fireEvent.click(metricsToggle("DSA"));
  await waitFor(() => expect(metricsOf("DSA").getAllByRole("listitem")).toHaveLength(2));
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

  it("has no New track form or colour buttons", async () => {
    await renderEmpty();
    expect(screen.queryByRole("form", { name: "New track" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add track" })).toBeNull();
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

  it("keeps the Metrics disclosure collapsed until opened, then loads that track's metrics", async () => {
    const fetchMock = await renderTracks({ [`GET ${METRICS_URL}`]: dsaMetrics });
    expect(metricsToggle("DSA").getAttribute("aria-expanded")).toBe("false");
    expect(callsTo(fetchMock, "GET", METRICS_URL)).toHaveLength(0);
    fireEvent.click(metricsToggle("DSA"));
    await waitFor(() => expect(metricsOf("DSA").getAllByRole("listitem")).toHaveLength(2));
    expect(metricsToggle("DSA").getAttribute("aria-expanded")).toBe("true");
    expect(callsTo(fetchMock, "GET", METRICS_URL)).toHaveLength(1);
  });

  it.each([
    ["Time", "duration", "minutes"],
    ["Lessons", "count", "chapters"],
  ])("lists the metric %s with a %s type chip and its unit", async (label, type, unit) => {
    await openMetrics();
    const item = metricsOf("DSA")
      .getAllByRole("listitem")
      .find((li) => within(li).queryByText(label)) as HTMLElement;
    expect(item).toBeDefined();
    expect(within(item).getByText(exact(type))).toBeDefined();
    expect(within(item).getByText(new RegExp(unit, "i"))).toBeDefined();
  });

  it("the add-metric form offers the six metric types", async () => {
    await openMetrics();
    const options = within(metricForm("DSA").getByRole("combobox", { name: "Type" })).getAllByRole("option") as HTMLOptionElement[];
    expect(options.map((o) => o.value)).toEqual(["number", "duration", "count", "boolean", "text", "rating"]);
  });

  it("adds a metric with label, type and unit and shows it in the list", async () => {
    const fetchMock = await openMetrics({
      [`POST ${METRICS_URL}`]: () => json(metricJson({ id: "77777777-7777-4777-8777-777777777771", key: "deep-work", label: "Deep work", type: "duration", unit: "hours" }), 201),
    });
    fireEvent.change(metricForm("DSA").getByLabelText("Label"), { target: { value: "Deep work" } });
    fireEvent.change(metricForm("DSA").getByRole("combobox", { name: "Type" }), { target: { value: "duration" } });
    fireEvent.change(metricForm("DSA").getByLabelText("Unit"), { target: { value: "hours" } });
    fireEvent.click(metricForm("DSA").getByRole("button", { name: "Add metric" }));
    await waitFor(() => expect(metricsOf("DSA").getAllByRole("listitem")).toHaveLength(3));
    expect(metricsOf("DSA").getByText("Deep work")).toBeDefined();
    expect(callsTo(fetchMock, "POST", METRICS_URL)[0]?.body).toEqual({ label: "Deep work", type: "duration", unit: "hours" });
    await waitFor(() => expect((metricForm("DSA").getByLabelText("Label") as HTMLInputElement).value).toBe(""));
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
    ["over 40 characters", "x".repeat(41)],
  ])("rejects a %s metric label inline without calling the api", async (_label, value) => {
    const fetchMock = await openMetrics();
    fireEvent.change(metricForm("DSA").getByLabelText("Label"), { target: { value } });
    fireEvent.click(metricForm("DSA").getByRole("button", { name: "Add metric" }));
    const label = metricForm("DSA").getByLabelText("Label");
    await waitFor(() => expect(label.getAttribute("aria-invalid")).toBe("true"));
    expect(callsTo(fetchMock, "POST", METRICS_URL)).toHaveLength(0);
  });

  it.each([
    ["a duplicate key", () => problem(409, "Conflict")],
    ["server error", () => problem(500, "Internal Server Error")],
  ])("shows an alert and keeps the metrics when adding fails with %s", async (_label, reply) => {
    await openMetrics({ [`POST ${METRICS_URL}`]: reply });
    fireEvent.change(metricForm("DSA").getByLabelText("Label"), { target: { value: "Time" } });
    fireEvent.click(metricForm("DSA").getByRole("button", { name: "Add metric" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(metricsOf("DSA").getAllByRole("listitem")).toHaveLength(2);
  });

  it("deletes a metric only after in-page confirmation", async () => {
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal("confirm", confirmSpy);
    const fetchMock = await openMetrics({ [`DELETE ${METRICS_URL}/${METRIC_ID}`]: () => new Response(null, { status: 204 }) });
    fireEvent.click(metricsOf("DSA").getByRole("button", { name: "Delete Time" }));
    expect(callsTo(fetchMock, "DELETE", `${METRICS_URL}/${METRIC_ID}`)).toHaveLength(0);
    fireEvent.click(within(rowOf("DSA")).getByRole("button", { name: "Delete metric" }));
    await waitFor(() => expect(metricsOf("DSA").getAllByRole("listitem")).toHaveLength(1));
    expect(metricsOf("DSA").getByText("Lessons")).toBeDefined();
    expect(callsTo(fetchMock, "DELETE", `${METRICS_URL}/${METRIC_ID}`)).toHaveLength(1);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("cancelling the metric delete confirmation makes no call and keeps the metric", async () => {
    const fetchMock = await openMetrics();
    fireEvent.click(metricsOf("DSA").getByRole("button", { name: "Delete Time" }));
    fireEvent.click(within(rowOf("DSA")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(within(rowOf("DSA")).queryByRole("button", { name: "Delete metric" })).toBeNull());
    expect(metricsOf("DSA").getAllByRole("listitem")).toHaveLength(2);
    expect(fetchMock.mock.calls.map((c) => requestOf(c as unknown[])).filter((r) => r.method === "DELETE")).toHaveLength(0);
  });

  it.each([
    ["another user's metric", () => problem(404, "Not Found")],
    ["server error", () => problem(500, "Internal Server Error")],
  ])("shows an alert and keeps the metric when deleting fails with %s", async (_label, reply) => {
    await openMetrics({ [`DELETE ${METRICS_URL}/${METRIC_ID}`]: reply });
    fireEvent.click(metricsOf("DSA").getByRole("button", { name: "Delete Time" }));
    fireEvent.click(within(rowOf("DSA")).getByRole("button", { name: "Delete metric" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(metricsOf("DSA").getByText("Time")).toBeDefined();
  });

  it.each([
    ["another user's track", () => problem(404, "Not Found")],
    ["server error", () => problem(500, "Internal Server Error")],
  ])("shows an alert when loading metrics fails with %s", async (_label, reply) => {
    await renderTracks({ [`GET ${METRICS_URL}`]: reply });
    fireEvent.click(metricsToggle("DSA"));
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});
