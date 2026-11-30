import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RepertoireCard } from "./RepertoireCard";
import { SONG_ID, callsTo, json, problem, repertoireJson, stubFetch } from "../lib/fetch-stub.fixture";

const OTHER_ID = "11111111-1111-4111-8111-111111111111";
const SONG_URL = `/api/guitar/repertoire/${SONG_ID}`;

const renderCard = async (routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({ "GET /api/guitar/repertoire": () => json([repertoireJson()]), ...routes });
  render(<RepertoireCard />);
  await screen.findByRole("form", { name: "Add song" });
  return fetchMock;
};

const addForm = () => within(screen.getByRole("form", { name: "Add song" }));
const songs = () => within(screen.getByRole("list", { name: "Songs" }));
const statusOf = (title = "Blackbird") => within(screen.getByRole("radiogroup", { name: `Status for ${title}` }));

const fillAdd = (title: string, artist: string, tabUrl = "") => {
  fireEvent.change(addForm().getByLabelText("Title"), { target: { value: title } });
  fireEvent.change(addForm().getByLabelText("Artist"), { target: { value: artist } });
  fireEvent.change(addForm().getByLabelText("Tab URL"), { target: { value: tabUrl } });
  fireEvent.click(addForm().getByRole("button", { name: "Add song" }));
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RepertoireCard: list", () => {
  it("shows each song with its artist and status", async () => {
    await renderCard();
    const item = within(await songs().findByRole("listitem"));
    expect(item.getByText("Blackbird")).toBeDefined();
    expect(item.getByText("The Beatles")).toBeDefined();
    expect((statusOf().getByRole("radio", { name: "Learning" }) as HTMLInputElement).checked).toBe(true);
  });

  it("offers the three statuses as a segmented control", async () => {
    await renderCard();
    await songs().findByRole("listitem");
    const radios = statusOf().getAllByRole("radio");
    expect(radios).toEqual(["Learning", "Polishing", "Performance ready"].map((name) => statusOf().getByRole("radio", { name })));
  });

  it("links an https tab safely in a new tab", async () => {
    await renderCard({ "GET /api/guitar/repertoire": () => json([repertoireJson({ tabUrl: "https://tabs.example.com/blackbird" })]) });
    const link = (await screen.findByRole("link", { name: /tab/i })) as HTMLAnchorElement;
    expect(link.href).toBe("https://tabs.example.com/blackbird");
    expect(link.target).toBe("_blank");
    expect(link.rel).toContain("noopener");
    expect(link.rel).toContain("noreferrer");
  });

  it("shows no tab link without a tab url", async () => {
    await renderCard();
    await songs().findByRole("listitem");
    expect(screen.queryByRole("link", { name: /tab/i })).toBeNull();
  });
});

describe("RepertoireCard: add", () => {
  it.each([
    ["without a tab", "Yesterday", "The Beatles", "", { title: "Yesterday", artist: "The Beatles" }],
    ["with an https tab", "Yesterday", "The Beatles", "https://tabs.example.com/yesterday", { title: "Yesterday", artist: "The Beatles", tabUrl: "https://tabs.example.com/yesterday" }],
  ])("posts a song %s and lists it", async (_label, title, artist, tabUrl, body) => {
    const fetchMock = await renderCard({
      "POST /api/guitar/repertoire": () => json(repertoireJson({ id: OTHER_ID, title, artist, tabUrl: tabUrl || null }), 201),
    });
    fillAdd(title, artist, tabUrl);
    expect(await songs().findByText("Yesterday")).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/guitar/repertoire")[0]!.body).toEqual(body);
  });

  it.each([
    ["an empty title", "", ""],
    ["an http tab url", "Yesterday", "http://tabs.example.com/yesterday"],
    ["a javascript tab url", "Yesterday", "javascript:alert(1)"],
    ["a title over 120 characters", "a".repeat(121), ""],
  ])("does not post %s", async (_label, title, tabUrl) => {
    const fetchMock = await renderCard();
    fillAdd(title, "", tabUrl);
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/guitar/repertoire")).toHaveLength(0));
  });

  it("a failed add shows an alert", async () => {
    await renderCard({ "POST /api/guitar/repertoire": () => problem(400, "Bad Request") });
    fillAdd("Yesterday", "The Beatles");
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});

describe("RepertoireCard: status and delete", () => {
  it.each([
    ["Polishing", "polishing"],
    ["Performance ready", "performance_ready"],
  ])("choosing %s patches the status", async (label, status) => {
    const fetchMock = await renderCard({ [`PATCH ${SONG_URL}`]: () => json(repertoireJson({ status })) });
    await songs().findByRole("listitem");
    fireEvent.click(statusOf().getByRole("radio", { name: label }));
    await waitFor(() => expect(callsTo(fetchMock, "PATCH", SONG_URL)).toHaveLength(1));
    expect(callsTo(fetchMock, "PATCH", SONG_URL)[0]!.body).toEqual({ status });
    await waitFor(() => expect((statusOf().getByRole("radio", { name: label }) as HTMLInputElement).checked).toBe(true));
  });

  it("a failed status change shows an alert and keeps the old status", async () => {
    await renderCard({ [`PATCH ${SONG_URL}`]: () => problem(404, "Not Found") });
    await songs().findByRole("listitem");
    fireEvent.click(statusOf().getByRole("radio", { name: "Polishing" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect((statusOf().getByRole("radio", { name: "Learning" }) as HTMLInputElement).checked).toBe(true);
  });

  it("deletes the song and removes it from the list", async () => {
    const fetchMock = await renderCard({ [`DELETE ${SONG_URL}`]: () => new Response(null, { status: 204 }) });
    fireEvent.click(await screen.findByRole("button", { name: "Delete Blackbird" }));
    await waitFor(() => expect(screen.queryByText("Blackbird")).toBeNull());
    expect(callsTo(fetchMock, "DELETE", SONG_URL)).toHaveLength(1);
  });
});
