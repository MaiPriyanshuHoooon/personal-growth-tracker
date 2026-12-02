import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AppShell } from "./AppShell";
import { callsTo, insightsChartsJson, insightsSummaryJson, json, planJson, problem, stubFetch, sundayReportJson, taskJson, todayJson, trackJson } from "../lib/fetch-stub.fixture";
import { storeTheme, stubReducedMotion } from "../lib/motion-stub.fixture";
import type { Motion } from "../lib/theme";

const destinations = [
  ["Today", "/"],
  ["Learn", "/learn"],
  ["Progress", "/progress"],
  ["Studio", "/studio"],
] as const;
const modes = ["System", "Graphite", "Case File", "Spruce", "Ember", "Violet", "Crimson"];
const accents = ["Azure", "Spruce", "Ember", "Violet", "Crimson"];
const scenes = ["Calm", "Seasonal", "Winter", "Autumn", "Spring", "Monsoon", "Ocean", "Aurora", "Cosmos"];
const motions = ["Full", "Reduced", "Off"];
const exact = (name: string) => new RegExp(`^${name}$`, "i");
const isoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const routes = () => ({
  "GET /api/today": () => json(todayJson([], isoToday())),
  "GET /api/tracks": () => json([]),
  "GET /api/chat": () => json([]),
  "GET /api/plan": () => problem(404, "Not Found"),
  [`GET /api/revision/due?date=${isoToday()}`]: () => json({ date: isoToday(), due: [], cumulative: [], upcoming: [] }),
  "GET /api/revision/due": () => json({ date: isoToday(), due: [], cumulative: [], upcoming: [] }),
  "GET /api/gaps": () => json([]),
  "GET /api/interviews": () => json([]),
  [`GET /api/insights/summary?date=${isoToday()}`]: () => json(insightsSummaryJson()),
  [`GET /api/insights/charts?date=${isoToday()}`]: () => json(insightsChartsJson()),
  [`GET /api/insights/report?week=${isoToday()}`]: () => json(sundayReportJson()),
});

const nav = () => within(screen.getByRole("navigation", { name: "Primary" }));
const navItem = (name: string) => nav().queryByRole("link", { name }) ?? nav().getByRole("button", { name });
const go = (name: string) => fireEvent.click(navItem(name));
const main = () => within(screen.getByRole("main"));
const heading = () => main().getByRole("heading", { level: 1 }).textContent;
const segmented = (name: string, hidden = false) => screen.queryByRole("radiogroup", { name, hidden }) ?? screen.getByRole("tablist", { name, hidden });
const option = (group: HTMLElement, name: string) => within(group).queryByRole("radio", { name }) ?? within(group).getByRole("tab", { name });
const isSelected = (element: HTMLElement) =>
  element.getAttribute("aria-checked") === "true" || element.getAttribute("aria-selected") === "true" || (element as HTMLInputElement).checked === true;
const profileDialog = () => screen.getByRole("dialog", { name: "Profile" });
const openProfile = () => fireEvent.click(screen.getByRole("button", { name: "Profile" }));
const groupOf = (name: string) => within(profileDialog()).queryByRole("radiogroup", { name }) ?? within(profileDialog()).getByRole("group", { name });
const renderAt = (path: string) => {
  window.history.replaceState(null, "", path);
  return render(<AppShell />);
};
const renderWithProfile = () => {
  renderAt("/");
  openProfile();
};
const popTo = (path: string) =>
  act(() => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
const commandBar = () => screen.getByRole("dialog", { name: "Command bar" });
const barSection = (name: string) => within(commandBar()).queryByRole("tab", { name }) ?? within(commandBar()).getByRole("button", { name });
const jumpItem = (name: string) => {
  const bar = within(commandBar());
  return bar.queryByRole("option", { name }) ?? bar.queryByRole("link", { name }) ?? bar.getByRole("button", { name });
};

let fetchMock: ReturnType<typeof stubFetch>;

beforeEach(() => {
  storeTheme({ look: "graphite" });
  window.history.replaceState(null, "", "/");
  fetchMock = stubFetch(routes());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "startViewTransition");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  document.documentElement.removeAttribute("data-mode");
  document.documentElement.removeAttribute("data-room");
  document.documentElement.removeAttribute("data-accent");
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-scene");
  document.documentElement.removeAttribute("data-motion");
});

describe("AppShell: primary navigation", () => {
  it("has exactly the four destinations Today, Learn, Progress, Studio", () => {
    renderAt("/");
    const items = [...nav().queryAllByRole("link"), ...nav().queryAllByRole("button")];
    expect(items.map((item) => item.textContent?.trim())).toEqual(destinations.map(([name]) => name));
  });

  it.each(destinations)("clicking %s pushes %s, marks it current and shows its h1", (name, path) => {
    renderAt(name === "Today" ? "/studio" : "/");
    const push = vi.spyOn(window.history, "pushState");
    go(name);
    expect(push).toHaveBeenCalledWith(expect.anything(), expect.anything(), path);
    expect(window.location.pathname).toBe(path);
    expect(navItem(name).getAttribute("aria-current")).toBe("page");
    destinations.filter(([other]) => other !== name).forEach(([other]) => expect(navItem(other).getAttribute("aria-current")).toBeNull());
    expect(main().getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(heading()).toBe(name);
  });

  it.each([
    ["/", "Today", "Today"],
    ["/learn", "Learn", "Learn"],
    ["/learn/review", "Learn", "Learn"],
    ["/learn/practice", "Learn", "Learn"],
    ["/learn/topics", "Learn", "Learn"],
    ["/progress", "Progress", "Progress"],
    ["/studio", "Studio", "Studio"],
    ["/profile", "Today", "Today"],
  ])("initial load at %s shows %s", (path, title, current) => {
    renderAt(path);
    expect(heading()).toBe(title);
    expect(navItem(current).getAttribute("aria-current")).toBe("page");
    expect(window.location.pathname).toBe(path);
  });

  it.each(["/nope", "/learn/nope", "/today", "/plan"])("unknown path %s shows Today and replaces the URL with /", (path) => {
    const replace = vi.spyOn(window.history, "replaceState");
    renderAt(path);
    expect(heading()).toBe("Today");
    expect(window.location.pathname).toBe("/");
    expect(replace).toHaveBeenCalledWith(expect.anything(), expect.anything(), "/");
  });

  it.each([
    ["/progress", "Progress"],
    ["/studio", "Studio"],
    ["/learn/practice", "Learn"],
    ["/", "Today"],
  ])("popstate to %s switches to %s", (path, title) => {
    renderAt(path === "/" ? "/studio" : "/");
    popTo(path);
    expect(heading()).toBe(title);
    expect(navItem(title).getAttribute("aria-current")).toBe("page");
  });
});

describe("AppShell: destinations", () => {
  it("Today shows the day view with a Day | Roadmap switch on Day", async () => {
    renderAt("/");
    expect(await main().findByText("Nothing planned today")).toBeDefined();
    const view = segmented("Today view");
    expect(isSelected(option(view, "Day"))).toBe(true);
    expect(isSelected(option(view, "Roadmap"))).toBe(false);
  });

  it("Today Roadmap shows the plan board and roadmap", async () => {
    renderAt("/");
    fireEvent.click(option(segmented("Today view"), "Roadmap"));
    expect(await main().findByRole("button", { name: "Load my 34-week roadmap" })).toBeDefined();
    expect(isSelected(option(segmented("Today view"), "Roadmap"))).toBe(true);
  });

  it.each([
    ["Review", "/learn/review", {}, async () => {
      expect(await main().findByText("All caught up")).toBeDefined();
      expect(main().getByRole("form", { name: "Add card" })).toBeDefined();
    }],
    ["Practice", "/learn/practice", {}, async () => {
      expect(await main().findByRole("form", { name: "Start mock" })).toBeDefined();
    }],
    ["Topics", "/learn/topics", { "GET /api/plan": () => json(planJson()) }, async () => {
      expect(await main().findByRole("list", { name: "Topics path" })).toBeDefined();
      expect(main().queryByRole("region", { name: "Week view" })).toBeNull();
    }],
  ])("Learn section %s pushes %s and shows its content", async (name, path, extraRoutes, expectContent) => {
    fetchMock = stubFetch({ ...routes(), ...extraRoutes });
    renderAt(name === "Review" ? "/learn/practice" : "/learn");
    const push = vi.spyOn(window.history, "pushState");
    fireEvent.click(option(segmented("Learn section"), name));
    expect(push).toHaveBeenCalledWith(expect.anything(), expect.anything(), path);
    expect(window.location.pathname).toBe(path);
    expect(isSelected(option(segmented("Learn section"), name))).toBe(true);
    await expectContent();
  });

  it.each([
    ["/learn", "Review"],
    ["/learn/review", "Review"],
    ["/learn/practice", "Practice"],
    ["/learn/topics", "Topics"],
  ])("loading %s selects the %s section", (path, name) => {
    renderAt(path);
    expect(isSelected(option(segmented("Learn section"), name))).toBe(true);
  });

  it("Progress shows insights followed by a Career region", async () => {
    renderAt("/progress");
    const forecast = await main().findByRole("region", { name: "Forecast" });
    const career = await main().findByRole("region", { name: "Career" });
    expect(await main().findByRole("heading", { name: "Activity" })).toBeDefined();
    expect(within(career).getByRole("form", { name: "Add application" })).toBeDefined();
    expect(forecast.compareDocumentPosition(career) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("Studio shows the Studio tools tiles", async () => {
    renderAt("/studio");
    const tiles = await main().findByRole("list", { name: "Studio tools" });
    expect(within(tiles).getAllByRole("button")).toHaveLength(7);
  });

  it("Chat and Agents are not pages anywhere", async () => {
    renderAt("/");
    go("Learn");
    fireEvent.click(option(segmented("Learn section"), "Practice"));
    fireEvent.click(option(segmented("Learn section"), "Topics"));
    go("Progress");
    go("Studio");
    expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "Agent" })).toBeNull();
    expect(screen.queryByText("Arriving in a later milestone.")).toBeNull();
  });
});

describe("AppShell: pages stay mounted", () => {
  it("Today -> Learn -> Today fetches /today once", async () => {
    renderAt("/");
    await main().findByText("Nothing planned today");
    go("Learn");
    await main().findByText("All caught up");
    go("Today");
    await main().findByText("Nothing planned today");
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
  });

  it("a visited page that is not active is hidden, not removed", async () => {
    renderAt("/");
    go("Learn");
    expect(segmented("Today view", true).closest("[hidden]")).not.toBeNull();
    go("Today");
    expect(segmented("Today view").closest("[hidden]")).toBeNull();
    expect(segmented("Learn section", true).closest("[hidden]")).not.toBeNull();
  });
});

describe("AppShell: profile sheet", () => {
  it("the Profile button opens the Profile dialog and pushes /profile", () => {
    renderAt("/learn");
    const push = vi.spyOn(window.history, "pushState");
    openProfile();
    expect(profileDialog()).toBeDefined();
    expect(push).toHaveBeenCalledWith(expect.anything(), expect.anything(), "/profile");
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(profileDialog(), { key: "Escape" })],
    ["Close", () => fireEvent.click(within(profileDialog()).getByRole("button", { name: "Close" }))],
  ])("%s closes the dialog and returns to the previous path", async (_how, close) => {
    renderAt("/learn");
    openProfile();
    close();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Profile" })).toBeNull());
    await waitFor(() => expect(window.location.pathname).toBe("/learn"));
    expect(heading()).toBe("Learn");
  });

  it("opens on load at /profile over Today", () => {
    renderAt("/profile");
    expect(profileDialog()).toBeDefined();
  });

  it.each([
    ["the Theme radiogroup", (dialog: ReturnType<typeof within>) => dialog.findByRole("radiogroup", { name: "Theme" })],
    ["Tracks", (dialog: ReturnType<typeof within>) => dialog.findByRole("heading", { name: "Tracks" })],
    ["AI usage", (dialog: ReturnType<typeof within>) => dialog.findByRole("heading", { name: "AI usage" })],
    ["Passkeys", (dialog: ReturnType<typeof within>) => dialog.findByRole("heading", { name: "Passkeys" })],
    ["Your data", (dialog: ReturnType<typeof within>) => dialog.findByRole("heading", { name: "Your data" })],
    ["Download my data", (dialog: ReturnType<typeof within>) => dialog.findByRole("button", { name: "Download my data" })],
    ["Delete account", (dialog: ReturnType<typeof within>) => dialog.findByRole("button", { name: "Delete account" })],
    ["Sign out", (dialog: ReturnType<typeof within>) => dialog.findByRole("button", { name: "Sign out" })],
  ])("contains %s", async (_label, find) => {
    renderWithProfile();
    expect(await find(within(profileDialog()))).toBeDefined();
  });

  it("theme settings are not on the Today page", () => {
    renderAt("/");
    expect(screen.queryByRole("radiogroup", { name: "Theme" })).toBeNull();
  });
});

describe("AppShell: command bar", () => {
  it.each([
    ["Meta+K", () => fireEvent.keyDown(document, { key: "k", metaKey: true })],
    ["Ctrl+K", () => fireEvent.keyDown(document, { key: "k", ctrlKey: true })],
    ["the Search and ask button", () => fireEvent.click(screen.getByRole("button", { name: "Search and ask" }))],
  ])("%s opens the Command bar", (_how, open) => {
    renderAt("/");
    expect(screen.queryByRole("dialog", { name: "Command bar" })).toBeNull();
    open();
    expect(commandBar()).toBeDefined();
  });

  it.each([
    ["Ask AI", async () => expect(await within(commandBar()).findByRole("button", { name: "New chat" })).toBeDefined()],
    ["Proposals", async () => expect(await within(commandBar()).findByRole("radiogroup", { name: "Agent" })).toBeDefined()],
    ["Jump to", async () => expect(jumpItem("Studio")).toBeDefined()],
    ["Quick add", async () => expect(await within(commandBar()).findByRole("form", { name: "Quick add task" })).toBeDefined()],
  ])("the %s section shows its content", async (name, expectContent) => {
    renderAt("/");
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    fireEvent.click(barSection(name));
    await expectContent();
  });

  it.each([...destinations, ["Profile", "/profile"]] as const)("Jump to %s goes to %s and closes the bar", async (name, path) => {
    renderAt(name === "Today" ? "/studio" : "/");
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    fireEvent.click(barSection("Jump to"));
    fireEvent.click(jumpItem(name));
    expect(window.location.pathname).toBe(path);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Command bar" })).toBeNull());
    if (name === "Profile") expect(profileDialog()).toBeDefined();
    else expect(heading()).toBe(name);
  });

  it("Escape closes the bar and returns focus to the opener", async () => {
    renderAt("/");
    const opener = screen.getByRole("button", { name: "Search and ask" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(commandBar(), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Command bar" })).toBeNull());
    expect(document.activeElement).toBe(opener);
  });
});

describe("AppShell: command bar quick add", () => {
  const NEW_TASK = taskJson({ id: "77777777-7777-4777-8777-777777777777", title: "Practise scales", minutes: 20, plannedDate: isoToday() });
  const form = () => within(within(commandBar()).getByRole("form", { name: "Quick add task" }));

  const openQuickAdd = async (extraRoutes: Parameters<typeof stubFetch>[0] = {}) => {
    let added = false;
    fetchMock = stubFetch({
      ...routes(),
      "GET /api/tracks": () => json([trackJson(), trackJson({ id: "22222222-2222-4222-8222-222222222222", name: "Guitar" })]),
      "GET /api/today": () => json(todayJson(added ? [NEW_TASK] : [], isoToday())),
      "POST /api/tasks": () => {
        added = true;
        return json(NEW_TASK, 201);
      },
      ...extraRoutes,
    });
    renderAt("/");
    await main().findByText("Nothing planned today");
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    fireEvent.click(barSection("Quick add"));
    await form().findByRole("option", { name: "Guitar" });
  };

  it("has Title, Minutes, Track from /api/tracks and a Date defaulting to today", async () => {
    await openQuickAdd();
    expect(form().getByRole("textbox", { name: "Title" })).toBeDefined();
    expect(form().getByRole("spinbutton", { name: "Minutes" })).toBeDefined();
    const track = form().getByRole("combobox", { name: "Track" });
    expect(within(track).getAllByRole("option").map((option) => option.textContent)).toEqual(["DSA", "Guitar"]);
    expect((form().getByLabelText("Date") as HTMLInputElement).value).toBe(isoToday());
  });

  it("posts the task to /api/tasks and says Added", async () => {
    await openQuickAdd();
    fireEvent.change(form().getByRole("textbox", { name: "Title" }), { target: { value: "Practise scales" } });
    fireEvent.change(form().getByRole("spinbutton", { name: "Minutes" }), { target: { value: "20" } });
    fireEvent.change(form().getByRole("combobox", { name: "Track" }), { target: { value: "22222222-2222-4222-8222-222222222222" } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
    expect((await form().findByRole("status")).textContent).toMatch(/Added/);
    expect(callsTo(fetchMock, "POST", "/api/tasks")).toHaveLength(1);
    expect(callsTo(fetchMock, "POST", "/api/tasks")[0]).toMatchObject({
      body: { title: "Practise scales", minutes: 20, trackId: "22222222-2222-4222-8222-222222222222", plannedDate: isoToday() },
      credentials: "include",
    });
  });

  it("the new task shows on Today without a reload", async () => {
    await openQuickAdd();
    fireEvent.change(form().getByRole("textbox", { name: "Title" }), { target: { value: "Practise scales" } });
    fireEvent.change(form().getByRole("spinbutton", { name: "Minutes" }), { target: { value: "20" } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
    await form().findByRole("status");
    fireEvent.keyDown(commandBar(), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Command bar" })).toBeNull());
    expect(await main().findByRole("checkbox", { name: "Practise scales" })).toBeDefined();
  });

  it.each([
    ["an empty title", "", "20"],
    ["zero minutes", "Practise scales", "0"],
  ])("rejects %s without posting", async (_label, title, minutes) => {
    await openQuickAdd();
    fireEvent.change(form().getByRole("textbox", { name: "Title" }), { target: { value: title } });
    fireEvent.change(form().getByRole("spinbutton", { name: "Minutes" }), { target: { value: minutes } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(callsTo(fetchMock, "POST", "/api/tasks")).toHaveLength(0);
    expect(form().queryByText(/Added/)).toBeNull();
  });

  it("a failed post shows an alert and no Added", async () => {
    await openQuickAdd({ "POST /api/tasks": () => problem(500, "Internal Server Error") });
    fireEvent.change(form().getByRole("textbox", { name: "Title" }), { target: { value: "Practise scales" } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
    expect(await form().findByRole("alert")).toBeDefined();
    expect(form().queryByText(/Added/)).toBeNull();
  });
});

describe("AppShell: appearance in the profile sheet", () => {
  it.each([
    ...modes.map((name) => ["Theme", name]),
    ...accents.map((name) => ["Accent", name]),
    ...scenes.map((name) => ["Scene", name]),
    ...motions.map((name) => ["Motion", name]),
  ])("%s group offers %s", (group, name) => {
    renderWithProfile();
    expect(within(groupOf(group)).getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it.each([
    ["Theme", modes.length],
    ["Accent", accents.length],
    ["Scene", scenes.length],
    ["Motion", motions.length],
  ] as const)("%s group has exactly %s options", (group, count) => {
    renderWithProfile();
    expect(within(groupOf(group)).getAllByRole("radio")).toHaveLength(count);
  });

  it("starts with Graphite, Spruce, Calm and Full checked", () => {
    renderWithProfile();
    const radio = (group: string, name: string) => within(groupOf(group)).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Theme", "Graphite").checked).toBe(true);
    expect(radio("Accent", "Spruce").checked).toBe(true);
    expect(radio("Scene", "Calm").checked).toBe(true);
    expect(radio("Motion", "Full").checked).toBe(true);
  });

  it.each([
    ["Scene", ["Cosmos"], "data-scene", "cosmos"],
    ["Scene", ["Seasonal"], "data-scene", "seasonal"],
    ["Scene", ["Winter"], "data-scene", "winter"],
    ["Scene", ["Monsoon"], "data-scene", "monsoon"],
    ["Scene", ["Aurora"], "data-scene", "aurora"],
    ["Scene", ["Ocean"], "data-scene", "ocean"],
    ["Scene", ["Ocean", "Calm"], "data-scene", "calm"],
    ["Motion", ["Reduced"], "data-motion", "reduced"],
    ["Motion", ["Off"], "data-motion", "off"],
    ["Motion", ["Off", "Full"], "data-motion", "full"],
  ] as const)("%s choosing %j sets %s to %s", (group, labels, attribute, expected) => {
    renderWithProfile();
    const radios = within(groupOf(group));
    labels.forEach((label) => fireEvent.click(radios.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute(attribute)).toBe(expected);
    expect((radios.getByRole("radio", { name: exact(labels.at(-1) ?? "") }) as HTMLInputElement).checked).toBe(true);
  });

  it("keeps mode, accent and motion when the scene changes, and saves all four", () => {
    renderWithProfile();
    const pick = (group: string, name: string) => fireEvent.click(within(groupOf(group)).getByRole("radio", { name: exact(name) }));
    pick("Theme", "Graphite");
    pick("Accent", "Ember");
    pick("Motion", "Reduced");
    pick("Scene", "Cosmos");
    const root = document.documentElement;
    expect([root.getAttribute("data-mode"), root.getAttribute("data-accent"), root.getAttribute("data-motion"), root.getAttribute("data-scene")]).toEqual([
      "dark",
      "ember",
      "reduced",
      "cosmos",
    ]);
    expect(JSON.parse(localStorage.getItem("pgt-theme") ?? "null")).toEqual({ look: "graphite", accent: "ember", scene: "cosmos", motion: "reduced" });
  });

  it.each([
    ["Full", "animated", "1"],
    ["Reduced", "animated", "0.4"],
    ["Off", "still", "1"],
  ] as const)("Motion %s keeps the scene on screen as %s with density %s", (motionName, sceneMode, density) => {
    renderWithProfile();
    fireEvent.click(within(groupOf("Scene")).getByRole("radio", { name: exact("Cosmos") }));
    fireEvent.click(within(groupOf("Motion")).getByRole("radio", { name: exact(motionName) }));
    const layer = document.querySelector("[data-testid='scene-layer']");
    expect(layer?.getAttribute("data-scene-mode")).toBe(sceneMode);
    expect(layer?.getAttribute("data-density")).toBe(density);
    expect(document.querySelector("[data-testid='scene-scrim']")).not.toBeNull();
  });

  it("restores a saved scene and motion on first render", () => {
    localStorage.setItem("pgt-theme", JSON.stringify({ look: "casefile", accent: "azure", scene: "ocean", motion: "off" }));
    renderWithProfile();
    const radio = (group: string, name: string) => within(groupOf(group)).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Scene", "Ocean").checked).toBe(true);
    expect(radio("Motion", "Off").checked).toBe(true);
  });

  it.each(accents.map((name, i) => [accents[(i + 1) % accents.length] ?? name, name]))("choosing %s then %s sets data-accent to the latter", (first, second) => {
    renderWithProfile();
    const group = within(groupOf("Accent"));
    fireEvent.click(group.getByRole("radio", { name: exact(first) }));
    fireEvent.click(group.getByRole("radio", { name: exact(second) }));
    expect(document.documentElement.getAttribute("data-accent")).toBe(second.toLowerCase());
    expect((group.getByRole("radio", { name: exact(second) }) as HTMLInputElement).checked).toBe(true);
  });

  it.each([
    [["Case File"], "light"],
    [["Graphite"], "dark"],
    [["Graphite", "System"], null],
    [["Case File", "System"], null],
    [["Graphite", "Case File"], "light"],
  ])("choosing %j sets data-mode to %s", (labels, expected) => {
    renderWithProfile();
    const group = within(groupOf("Theme"));
    labels.forEach((label) => fireEvent.click(group.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute("data-mode")).toBe(expected);
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("keeps the chosen accent when the mode changes", () => {
    renderWithProfile();
    fireEvent.click(within(groupOf("Accent")).getByRole("radio", { name: exact("Violet") }));
    fireEvent.click(within(groupOf("Theme")).getByRole("radio", { name: exact("Case File") }));
    expect(document.documentElement.getAttribute("data-mode")).toBe("light");
    expect(document.documentElement.getAttribute("data-accent")).toBe("violet");
  });
});

describe("AppShell: route transitions", () => {
  const stubViewTransition = () => {
    const callbacks: (() => void)[] = [];
    const startViewTransition = vi.fn((callback: () => void) => {
      callbacks.push(callback);
      const done = Promise.resolve();
      return { finished: done, ready: done, updateCallbackDone: done, skipTransition: () => undefined };
    });
    Object.defineProperty(document, "startViewTransition", { value: startViewTransition, configurable: true, writable: true });
    return { startViewTransition, callbacks };
  };

  it.each([
    ["supported", "full", false, true],
    ["supported", "reduced", false, false],
    ["supported", "off", false, false],
    ["supported", "full", true, false],
    ["unsupported", "full", false, false],
    ["unsupported", "reduced", false, false],
    ["unsupported", "full", true, false],
  ] as [string, Motion, boolean, boolean][])("view transitions %s, %s motion, prefers-reduced %s -> transition %s", (support, motion, prefersReduced, transitions) => {
    stubReducedMotion(prefersReduced);
    storeTheme({ motion });
    const stub = support === "supported" ? stubViewTransition() : null;
    renderAt("/");
    go("Learn");
    if (!transitions) {
      expect(heading()).toBe("Learn");
      if (stub) expect(stub.startViewTransition).not.toHaveBeenCalled();
      return;
    }
    expect(stub!.startViewTransition).toHaveBeenCalledTimes(1);
    expect(heading()).toBe("Today");
    act(() => stub!.callbacks[0]!());
    expect(heading()).toBe("Learn");
  });
});

describe("AppShell: day rollover", () => {
  const BEFORE_MIDNIGHT_IST = new Date("2026-12-01T18:29:00.000Z");
  const AFTER_MIDNIGHT_IST = new Date("2026-12-01T18:31:00.000Z");
  const week = () => within(main().getByRole("list", { name: "Week" }));
  const fireVisible = () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
  };
  const fireFocus = () => window.dispatchEvent(new Event("focus"));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(BEFORE_MIDNIGHT_IST);
    fetchMock = stubFetch({ ...routes(), "GET /api/revision/due?date=2026-12-02": () => json({ date: "2026-12-02", due: [], cumulative: [], upcoming: [] }) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["the tab becomes visible", fireVisible],
    ["the window regains focus", fireFocus],
  ])("moves today to the new IST day once %s after midnight", async (_label, wake) => {
    renderAt("/");
    expect(week().getByRole("button", { name: "Tuesday 1 December" }).getAttribute("aria-current")).toBe("date");
    vi.setSystemTime(AFTER_MIDNIGHT_IST);
    act(() => wake());
    await waitFor(() => expect(week().getByRole("button", { name: "Wednesday 2 December" }).getAttribute("aria-current")).toBe("date"));
    expect(week().getByRole("button", { name: "Tuesday 1 December" }).getAttribute("aria-current")).toBeNull();
    await waitFor(() => expect(callsTo(fetchMock, "GET", "/api/revision/due?date=2026-12-02")).toHaveLength(1));
  });

  it("keeps today when focus returns on the same day", async () => {
    renderAt("/");
    vi.setSystemTime(new Date("2026-12-01T18:29:50.000Z"));
    act(() => fireFocus());
    expect(week().getByRole("button", { name: "Tuesday 1 December" }).getAttribute("aria-current")).toBe("date");
    expect(callsTo(fetchMock, "GET", "/api/revision/due?date=2026-12-02")).toHaveLength(0);
  });
});
