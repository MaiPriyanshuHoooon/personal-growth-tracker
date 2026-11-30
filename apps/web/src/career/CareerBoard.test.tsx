import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CareerBoard } from "./CareerBoard";
import { applicationJson, callsTo, json, problem, stubFetch } from "../lib/fetch-stub.fixture";

const URL = "/api/career/applications";
const COLUMNS = ["Wishlist", "Applied", "Screen", "Interview", "Offer", "Rejected"];

const stripe = applicationJson({ company: "Stripe", stage: "applied" });
const razorpay = applicationJson({ company: "Razorpay", role: "SDE 2", stage: "applied", position: 1 });
const zerodha = applicationJson({ company: "Zerodha", stage: "wishlist" });
const BOARD = [zerodha, stripe, razorpay];

const renderBoard = async (routes: Parameters<typeof stubFetch>[0] = {}, apps: unknown[] = BOARD) => {
  const fetchMock = stubFetch({ [`GET ${URL}`]: () => json(apps), ...routes });
  render(<CareerBoard />);
  await screen.findByRole("list", { name: "Wishlist" });
  return fetchMock;
};

const column = (stage: string) => within(screen.getByRole("list", { name: stage }));
const companies = (stage: string) => column(stage).queryAllByRole("listitem").map((li) => li.textContent);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CareerBoard: columns", () => {
  it("has one column per stage in order with a count in each heading", async () => {
    await renderBoard();
    ["Wishlist (1)", "Applied (2)", "Screen (0)", "Interview (0)", "Offer (0)", "Rejected (0)"].forEach((name) => expect(screen.getByRole("heading", { name })).toBeDefined());
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("aria-label")).filter((name) => COLUMNS.includes(name ?? ""))).toEqual(COLUMNS);
  });

  it("places each application in its stage, by position, showing company and role", async () => {
    await renderBoard();
    expect(companies("Applied")).toEqual([expect.stringContaining("Stripe"), expect.stringContaining("Razorpay")]);
    expect(column("Applied").getByText("SDE 2")).toBeDefined();
    expect(companies("Wishlist")).toEqual([expect.stringContaining("Zerodha")]);
    expect(companies("Offer")).toEqual([]);
  });

  it("a load failure shows an alert", async () => {
    stubFetch({ [`GET ${URL}`]: () => problem(500, "Internal Server Error") });
    render(<CareerBoard />);
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});

describe("CareerBoard: add", () => {
  const fill = (company: string, role: string) => {
    fireEvent.change(screen.getByLabelText("Company"), { target: { value: company } });
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: role } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
  };

  it("Add posts the application and shows it in its column", async () => {
    const created = applicationJson({ company: "Swiggy", role: "Platform engineer" });
    const fetchMock = await renderBoard({ [`POST ${URL}`]: () => json(created, 201) });
    fill("Swiggy", "Platform engineer");
    await waitFor(() => expect(companies("Wishlist")).toHaveLength(2));
    expect(callsTo(fetchMock, "POST", URL)[0]).toMatchObject({ body: { company: "Swiggy", role: "Platform engineer" }, credentials: "include" });
    expect(screen.getByRole("heading", { name: "Wishlist (2)" })).toBeDefined();
    expect((screen.getByLabelText("Company") as HTMLInputElement).value).toBe("");
  });

  it("sends the chosen stage", async () => {
    const fetchMock = await renderBoard({ [`POST ${URL}`]: () => json(applicationJson({ company: "Swiggy", stage: "screen" }), 201) });
    fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "screen" } });
    fill("Swiggy", "Platform engineer");
    await waitFor(() => expect(companies("Screen")).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", URL)[0]!.body).toMatchObject({ stage: "screen" });
  });

  it.each([
    ["an empty company", "", "Backend"],
    ["a whitespace role", "Swiggy", "   "],
    ["an 81-char company", "a".repeat(81), "Backend"],
  ])("does not post %s", async (_label, company, role) => {
    const fetchMock = await renderBoard();
    fill(company, role);
    await waitFor(() => expect(callsTo(fetchMock, "POST", URL)).toHaveLength(0));
  });
});

describe("CareerBoard: Move to menu", () => {
  const openMenu = (company: string) => {
    fireEvent.click(screen.getByRole("button", { name: `Move ${company}` }));
    return within(screen.getByRole("menu"));
  };

  it("lists every other stage and focuses the first item", async () => {
    await renderBoard();
    const menu = openMenu("Stripe");
    const items = menu.getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["Wishlist", "Screen", "Interview", "Offer", "Rejected"]);
    await waitFor(() => expect(document.activeElement).toBe(items[0]));
  });

  it("Escape closes the menu and returns focus to its button", async () => {
    await renderBoard();
    openMenu("Stripe");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move Stripe" }));
  });

  it("choosing a stage PATCHes it and moves the card to that column", async () => {
    const url = `${URL}/${stripe.id}`;
    const fetchMock = await renderBoard({ [`PATCH ${url}`]: () => json({ ...stripe, stage: "interview", position: 0 }) });
    fireEvent.click(openMenu("Stripe").getByRole("menuitem", { name: "Interview" }));
    await waitFor(() => expect(companies("Interview")).toEqual([expect.stringContaining("Stripe")]));
    expect(companies("Applied")).toEqual([expect.stringContaining("Razorpay")]);
    expect(callsTo(fetchMock, "PATCH", url)[0]).toMatchObject({ body: { stage: "interview" }, credentials: "include" });
    expect(screen.getByRole("heading", { name: "Interview (1)" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Applied (1)" })).toBeDefined();
  });

  it("a failed move shows an alert and keeps the card", async () => {
    await renderBoard({ [`PATCH ${URL}/${stripe.id}`]: () => problem(404, "Not Found") });
    fireEvent.click(openMenu("Stripe").getByRole("menuitem", { name: "Offer" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(companies("Applied")).toHaveLength(2);
    expect(companies("Offer")).toEqual([]);
  });
});

describe("CareerBoard: delete", () => {
  it("Delete removes the card after the server confirms", async () => {
    const url = `${URL}/${zerodha.id}`;
    const fetchMock = await renderBoard({ [`DELETE ${url}`]: () => new Response(null, { status: 204 }) });
    fireEvent.click(screen.getByRole("button", { name: "Delete Zerodha" }));
    await waitFor(() => expect(companies("Wishlist")).toEqual([]));
    expect(callsTo(fetchMock, "DELETE", url)).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Wishlist (0)" })).toBeDefined();
  });

  it("a failed delete keeps the card and shows an alert", async () => {
    await renderBoard({ [`DELETE ${URL}/${zerodha.id}`]: () => problem(500, "Internal Server Error") });
    fireEvent.click(screen.getByRole("button", { name: "Delete Zerodha" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(companies("Wishlist")).toHaveLength(1);
  });
});
