import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DataCard } from "./DataCard";
import { callsTo, json, never, problem, sessionBody, stubFetch, user } from "../lib/fetch-stub.fixture";

const EXPORT_BODY = { exportedAt: "2026-11-30T04:00:00.000Z", user: { email: user.email, name: user.name, createdAt: "2026-11-01T00:00:00.000Z" }, tracks: [] };

const exportResponse = () =>
  new Response(JSON.stringify(EXPORT_BODY), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "content-disposition": 'attachment; filename="growth-export-2026-11-30.json"',
      "cache-control": "no-store",
    },
  });

type Routes = Parameters<typeof stubFetch>[0];

const reload = vi.fn();
const originalLocation = window.location;
const originalUrlStatics = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
const clicks: { href: string; download: string }[] = [];
let createObjectURL: ReturnType<typeof vi.fn>;
let revokeObjectURL: ReturnType<typeof vi.fn>;

const renderCard = async (routes: Routes = {}) => {
  const fetchMock = stubFetch({ "GET /api/auth/get-session": () => json(sessionBody), "GET /api/export": exportResponse, ...routes });
  render(<DataCard />);
  await screen.findByRole("heading", { name: "Your data" });
  return fetchMock;
};

const openConfirm = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Delete account" }));
  return screen.findByRole("textbox", { name: /email/i });
};

const confirmButton = () => screen.getByRole("button", { name: "Delete my account" }) as HTMLButtonElement;

beforeEach(() => {
  clicks.length = 0;
  createObjectURL = vi.fn(() => "blob:growth-export");
  revokeObjectURL = vi.fn();
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicks.push({ href: this.href, download: this.download });
  });
  Object.defineProperty(window, "location", { configurable: true, value: { ...originalLocation, reload } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  reload.mockReset();
  Object.assign(URL, originalUrlStatics);
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
});

describe("DataCard: download", () => {
  it("Download my data fetches the export once and saves it under the server's filename", async () => {
    const fetchMock = await renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download my data" }));
    await waitFor(() => expect(clicks).toEqual([{ href: "blob:growth-export", download: "growth-export-2026-11-30.json" }]));
    expect(callsTo(fetchMock, "GET", "/api/export")).toHaveLength(1);
    const blob = createObjectURL.mock.calls[0]![0] as Blob;
    expect(JSON.parse(await blob.text())).toEqual(EXPORT_BODY);
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith("blob:growth-export"));
  });

  it("downloading twice fetches fresh data each time", async () => {
    const fetchMock = await renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download my data" }));
    await waitFor(() => expect(clicks).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Download my data" }));
    await waitFor(() => expect(clicks).toHaveLength(2));
    expect(callsTo(fetchMock, "GET", "/api/export")).toHaveLength(2);
  });

  it("the download button is disabled while the export is in flight", async () => {
    await renderCard({ "GET /api/export": never });
    fireEvent.click(screen.getByRole("button", { name: "Download my data" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Download my data" }) as HTMLButtonElement).disabled).toBe(true));
  });

  it.each([
    ["the server errors", () => problem(500, "Internal Server Error")],
    ["the session expired", () => problem(401, "Unauthorized")],
    ["the network fails", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("shows an alert and saves nothing when %s", async (_label, handler) => {
    await renderCard({ "GET /api/export": handler });
    fireEvent.click(screen.getByRole("button", { name: "Download my data" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(clicks).toEqual([]);
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});

describe("DataCard: delete account", () => {
  it("does not offer the confirm field until Delete account is pressed", async () => {
    await renderCard();
    expect(screen.queryByRole("textbox", { name: /email/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete my account" })).toBeNull();
  });

  it.each([
    ["nothing typed", ""],
    ["a different email", "someone@example.com"],
    ["a prefix", user.email.slice(0, -1)],
    ["extra text", `${user.email}x`],
    ["different case", user.email.toUpperCase()],
  ])("the confirm button stays disabled with %s", async (_label, typed) => {
    await renderCard();
    fireEvent.change(await openConfirm(), { target: { value: typed } });
    expect(confirmButton().disabled).toBe(true);
  });

  it("typing the exact email enables the button, which deletes the account and reloads", async () => {
    const fetchMock = await renderCard({ "DELETE /api/account": () => new Response(null, { status: 204 }) });
    fireEvent.change(await openConfirm(), { target: { value: user.email } });
    expect(confirmButton().disabled).toBe(false);
    fireEvent.click(confirmButton());
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    const calls = callsTo(fetchMock, "DELETE", "/api/account");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ body: { confirm: user.email }, contentType: "application/json", credentials: "include" });
  });

  it("a disabled confirm button never sends the delete", async () => {
    const fetchMock = await renderCard({ "DELETE /api/account": () => new Response(null, { status: 204 }) });
    fireEvent.change(await openConfirm(), { target: { value: "wrong@example.com" } });
    fireEvent.click(confirmButton());
    expect(callsTo(fetchMock, "DELETE", "/api/account")).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });

  it.each([
    ["the server refuses", () => problem(400, "Bad Request")],
    ["the server errors", () => problem(500, "Internal Server Error")],
    ["the network fails", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("shows an alert and does not reload when %s", async (_label, handler) => {
    await renderCard({ "DELETE /api/account": handler });
    fireEvent.change(await openConfirm(), { target: { value: user.email } });
    fireEvent.click(confirmButton());
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(reload).not.toHaveBeenCalled();
  });
});
