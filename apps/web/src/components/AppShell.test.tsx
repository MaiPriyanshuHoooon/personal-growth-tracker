import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AppShell } from "./AppShell";
import { callsTo, chatThreadJson, conversationJson, insightsChartsJson, PROPOSAL_ID, roadmapProposalJson, insightsSummaryJson, json, planJson, problem, sessionBody, stubFetch, sundayReportJson, todayJson } from "../lib/fetch-stub.fixture";
import { storeTheme, stubReducedMotion } from "../lib/motion-stub.fixture";
import { installAudio } from "../guitar/audio.fixture";
import type { Motion } from "../lib/theme";

vi.mock("@coderline/alphatab", () => ({ AlphaTabApi: class {} }));

const modules = [
  ["Today", "/"],
  ["Roadmap", "/roadmap"],
  ["Learn", "/learn/review"],
  ["Studio", "/studio/tuner"],
  ["Chat", "/chat"],
  ["Progress", "/progress"],
  ["Career", "/career"],
  ["Settings", "/settings"],
] as const;
const subItems = [
  ["Roadmap", "Plan", "/roadmap"],
  ["Roadmap", "Customize", "/roadmap/edit"],
  ["Learn", "Review", "/learn/review"],
  ["Learn", "Practice", "/learn/practice"],
  ["Learn", "Topics", "/learn/topics"],
  ["Studio", "Tuner", "/studio/tuner"],
  ["Studio", "Practice", "/studio/practice"],
  ["Studio", "Tabs", "/studio/tabs"],
  ["Progress", "Overview", "/progress"],
  ["Progress", "Activity", "/progress/activity"],
  ["Progress", "Charts", "/progress/charts"],
] as const;
const disclosures = ["Roadmap", "Learn", "Studio", "Chat", "Progress"];
const links = modules.filter(([name]) => !disclosures.includes(name));
const studioTools = [
  ["Tuner", "/studio/tuner", "Start tuner"],
  ["Practice", "/studio/practice", "Start both"],
  ["Tabs", "/studio/tabs", "Open tab viewer"],
] as const;
const modes = ["System", "Graphite", "Case File", "Spruce", "Ember", "Violet", "Crimson"];
const scenes = ["Calm", "Autumn", "Ocean", "Aurora", "Cherry blossom"];
const motions = ["Full", "Reduced", "Off"];
const titleAt = (path: string) => subItems.find(([, , subPath]) => subPath === path)?.[1] ?? modules.find(([, modulePath]) => modulePath === path)?.[0];
const exact = (name: string) => new RegExp(`^${name}$`, "i");
const isoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const routes = () => ({
  "GET /api/today": () => json(todayJson([], isoToday())),
  "GET /api/tracks": () => json([]),
  "GET /api/chat": () => json([]),
  "GET /api/plan": () => problem(404, "Not Found"),
  "GET /api/auth/get-session": () => json(sessionBody),
  [`GET /api/revision/due?date=${isoToday()}`]: () => json({ date: isoToday(), due: [], cumulative: [], upcoming: [] }),
  "GET /api/revision/due": () => json({ date: isoToday(), due: [], cumulative: [], upcoming: [] }),
  "GET /api/gaps": () => json([]),
  "GET /api/interviews": () => json([]),
  [`GET /api/insights/summary?date=${isoToday()}`]: () => json(insightsSummaryJson()),
  [`GET /api/insights/charts?date=${isoToday()}`]: () => json(insightsChartsJson()),
  [`GET /api/insights/report?week=${isoToday()}`]: () => json(sundayReportJson()),
});

const navElement = () => screen.getByRole("navigation", { name: "Primary" });
const nav = () => within(navElement());
const navItem = (name: string) => nav().queryByRole("link", { name }) ?? nav().getByRole("button", { name });
const go = (name: string) => fireEvent.click(navItem(name));
const visit = (name: string) => {
  if (!disclosures.includes(name)) return go(name);
  if (navItem(name).getAttribute("aria-expanded") !== "true") go(name);
  const first = subItems.find(([module]) => module === name);
  fireEvent.click(nav().getByRole("link", { name: first?.[1] ?? name }));
};
const main = () => within(screen.getByRole("main"));
const heading = () => main().getByRole("heading", { level: 1 }).textContent;
const renderAt = (path: string) => {
  window.history.replaceState(null, "", path);
  return render(<AppShell />);
};
const popTo = (path: string) =>
  act(() => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
const phoneWidth = () => {
  const original = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ ...original(query), matches: query.includes("max-width: 767px") }) as MediaQueryList);
};
const appearanceButton = () => screen.getByRole("button", { name: "Appearance" });
const popover = () => screen.getByRole("dialog", { name: "Appearance" });
const queryPopover = () => screen.queryByRole("dialog", { name: "Appearance" });
const openAppearance = () => fireEvent.click(appearanceButton());
const groupOf = (name: string) => within(popover()).queryByRole("radiogroup", { name }) ?? within(popover()).getByRole("group", { name });
const renderWithAppearance = () => {
  renderAt("/");
  openAppearance();
};
const brand = "Personal Growth Tracker";

let fetchMock: ReturnType<typeof stubFetch>;

beforeEach(() => {
  storeTheme({ look: "graphite" });
  window.history.replaceState(null, "", "/");
  installAudio();
  fetchMock = stubFetch(routes());
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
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

describe("AppShell: sidebar", () => {
  it("shows the brand text Personal Growth Tracker", () => {
    renderAt("/");
    expect(nav().getByText(brand)).toBeDefined();
    expect(screen.queryByText(exact("Growth"))).toBeNull();
  });

  it("lists the eight modules in order with Settings last", () => {
    renderAt("/");
    const items = [...nav().queryAllByRole("link"), ...nav().queryAllByRole("button")]
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      .map((item) => item.textContent?.trim())
      .filter((text) => text !== brand);
    expect(items).toEqual(modules.map(([name]) => name));
  });

  it("does not track the pointer on the nav", async () => {
    stubReducedMotion(false);
    renderAt("/");
    const element = navElement();
    fireEvent.pointerMove(element, { clientX: 40, clientY: 40 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(element.classList.contains("liquid")).toBe(false);
    [element, ...element.querySelectorAll<HTMLElement>("*")].forEach((node) => {
      expect(node.style?.getPropertyValue("--lg-x") ?? "").toBe("");
      expect(node.style?.getPropertyValue("--lg-y") ?? "").toBe("");
    });
  });

  it.each(links)("clicking %s opens %s and shows its h1", (name, path) => {
    renderAt(name === "Today" ? "/career" : "/");
    const push = vi.spyOn(window.history, "pushState");
    go(name);
    expect(push).toHaveBeenCalledWith(expect.anything(), expect.anything(), path);
    expect(window.location.pathname).toBe(path);
    expect(main().getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(heading()).toBe(name);
    expect(navItem(name).getAttribute("aria-current")).toBe("page");
  });

  it("clicking Chat opens the chat page straight away with its history", async () => {
    renderAt("/career");
    go("Chat");
    expect(window.location.pathname).toBe("/chat");
    expect(heading()).toBe("Chat");
    expect(navItem("Chat").getAttribute("aria-expanded")).toBe("true");
    expect(await main().findByRole("textbox", { name: "Message" })).toBeDefined();
  });

  it.each(subItems.filter(([module], index) => subItems.findIndex(([other]) => other === module) === index))(
    "clicking %s on a wide screen moves the selection and opens its drop-down, and only %s opens %s",
    (name, sub, path) => {
      renderAt("/career");
      const push = vi.spyOn(window.history, "pushState");
      go(name);
      expect(push).not.toHaveBeenCalled();
      expect(heading()).toBe("Career");
      expect(navItem(name).getAttribute("data-active")).toBe("true");
      expect(navItem("Career").getAttribute("data-active")).toBeNull();
      expect(navItem(name).getAttribute("aria-expanded")).toBe("true");
      disclosures.filter((other) => other !== name).forEach((other) => expect(navItem(other).getAttribute("aria-expanded")).toBe("false"));
      fireEvent.click(nav().getByRole("link", { name: sub }));
      expect(window.location.pathname).toBe(path);
      expect(heading()).toBe(sub);
      go(name);
      expect(navItem(name).getAttribute("aria-expanded")).toBe("false");
      expect(navItem(name).getAttribute("data-active")).toBe("true");
      go(name);
      go("Career");
      expect(navItem("Career").getAttribute("data-active")).toBe("true");
      expect(navItem(name).getAttribute("data-active")).toBeNull();
    },
  );

  it.each(modules.filter(([name]) => disclosures.includes(name)))("clicking %s on a phone opens %s", (name, path) => {
    phoneWidth();
    renderAt("/career");
    go(name);
    expect(window.location.pathname).toBe(path);
    expect(heading()).toBe(titleAt(path));
  });

  it.each(subItems)("initial load inside %s at %s marks it current", (module, name, path) => {
    renderAt(path);
    expect(heading()).toBe(name);
    expect(window.location.pathname).toBe(path);
    expect(navItem(module).getAttribute("aria-expanded")).toBe("true");
    expect(nav().getByRole("link", { name }).getAttribute("aria-current")).toBe("page");
    subItems
      .filter(([other, otherName]) => other === module && otherName !== name)
      .forEach(([, otherName]) => expect(nav().getByRole("link", { name: otherName }).getAttribute("aria-current")).toBeNull());
  });

  it.each(subItems)("clicking %s sub-item %s pushes %s", (module, name, path) => {
    renderAt(subItems.find(([other, otherName]) => other === module && otherName !== name)![2]);
    const push = vi.spyOn(window.history, "pushState");
    fireEvent.click(nav().getByRole("link", { name }));
    expect(push).toHaveBeenCalledWith(expect.anything(), expect.anything(), path);
    expect(window.location.pathname).toBe(path);
    expect(nav().getByRole("link", { name }).getAttribute("aria-current")).toBe("page");
    expect(heading()).toBe(name);
  });

  it.each([
    ["/", "Today"],
    ["/learn", "Review"],
    ["/studio", "Tuner"],
    ["/agents", "Chat"],
    ["/agents/planner", "Chat"],
    ["/chat", "Chat"],
    ["/progress", "Overview"],
    ["/career", "Career"],
    ["/settings", "Settings"],
  ])("initial load at %s shows %s", (path, title) => {
    renderAt(path);
    expect(heading()).toBe(title);
  });

  it.each(["/nope", "/learn/nope", "/today", "/plan", "/studio/coach", "/studio/metronome", "/chat/nope", "/roadmap/nope"])(
    "unknown path %s shows Today and replaces the URL with /",
    (path) => {
      const replace = vi.spyOn(window.history, "replaceState");
      renderAt(path);
      expect(heading()).toBe("Today");
      expect(window.location.pathname).toBe("/");
      expect(replace).toHaveBeenCalledWith(expect.anything(), expect.anything(), "/");
    },
  );

  it("/profile redirects to /settings", () => {
    const replace = vi.spyOn(window.history, "replaceState");
    renderAt("/profile");
    expect(window.location.pathname).toBe("/settings");
    expect(replace).toHaveBeenCalledWith(expect.anything(), expect.anything(), "/settings");
    expect(heading()).toBe("Settings");
    expect(screen.queryByRole("dialog", { name: "Profile" })).toBeNull();
  });

  it.each([
    ["/progress", "Overview"],
    ["/studio/practice", "Practice"],
    ["/learn/practice", "Practice"],
    ["/career", "Career"],
    ["/chat", "Chat"],
    ["/", "Today"],
  ])("popstate to %s switches to %s", (path, title) => {
    renderAt(path === "/" ? "/progress" : "/");
    popTo(path);
    expect(heading()).toBe(title);
  });
});

describe("AppShell: module content", () => {
  it.each([
    ["/", {}, async () => {
      expect(await main().findByText("Nothing planned today")).toBeDefined();
      expect(screen.queryByRole("radiogroup", { name: "Today view" })).toBeNull();
      expect(screen.queryByRole("tablist", { name: "Today view" })).toBeNull();
    }],
    ["/roadmap", {}, async () => {
      expect(await main().findByRole("button", { name: "Load my 34-week roadmap" })).toBeDefined();
    }],
    ["/learn/review", {}, async () => {
      expect(await main().findByText("All caught up")).toBeDefined();
      expect(main().getByRole("form", { name: "Add card" })).toBeDefined();
    }],
    ["/learn/practice", {}, async () => {
      expect(await main().findByRole("form", { name: "Start mock" })).toBeDefined();
    }],
    ["/learn/topics", { "GET /api/plan": () => json(planJson()) }, async () => {
      expect(await main().findByRole("list", { name: "Topics path" })).toBeDefined();
    }],
    ["/progress", {}, async () => {
      expect(await main().findByRole("region", { name: "Forecast" })).toBeDefined();
      expect(main().queryByRole("region", { name: "Career" })).toBeNull();
      expect(main().queryByRole("form", { name: "Add application" })).toBeNull();
    }],
    ["/career", {}, async () => {
      expect(await main().findByRole("form", { name: "Add application" })).toBeDefined();
      expect(main().queryByRole("region", { name: "Forecast" })).toBeNull();
    }],
  ])("%s shows its content", async (path, extraRoutes, expectContent) => {
    fetchMock = stubFetch({ ...routes(), ...extraRoutes });
    renderAt(path);
    await expectContent();
  });

  it.each(studioTools)("Studio %s at %s shows only that tool with its %s button", async (tool, path, button) => {
    renderAt(path);
    const region = await main().findByRole("region", { name: tool });
    expect(await within(region).findByRole("button", { name: button })).toBeDefined();
    studioTools.filter(([other]) => other !== tool).forEach(([other]) => expect(main().queryByRole("region", { name: other })).toBeNull());
    expect(main().queryByRole("list", { name: "Studio tools" })).toBeNull();
    expect(main().queryByRole("button", { name: /Back to Studio/ })).toBeNull();
  });

  it("Chat shows a composer with an icon Send button", async () => {
    renderAt("/chat");
    expect(await main().findByRole("button", { name: "Send" })).toBeDefined();
  });

  it("Chat lists its history under the module in the sidebar", async () => {
    renderAt("/chat");
    expect(navItem("Chat").getAttribute("aria-expanded")).toBe("true");
    expect(await nav().findByRole("button", { name: "New chat" })).toBeDefined();
  });

  it.each([
    ["Overview", "/progress", "Forecast"],
    ["Activity", "/progress/activity", "Activity"],
    ["Charts", "/progress/charts", "Topics"],
  ])("Progress %s at %s shows %s", async (_name, path, region) => {
    renderAt(path);
    expect(await main().findByRole("region", { name: region })).toBeDefined();
  });
});

describe("AppShell: pages stay mounted", () => {
  it("Today -> Learn -> Today fetches /today once", async () => {
    renderAt("/");
    await main().findByText("Nothing planned today");
    visit("Learn");
    await main().findByText("All caught up");
    go("Today");
    await main().findByText("Nothing planned today");
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
  });

  it("a visited page that is not active is hidden, not removed", async () => {
    renderAt("/");
    await main().findByText("Nothing planned today");
    visit("Learn");
    expect(screen.getByText("Nothing planned today").closest("[hidden]")).not.toBeNull();
    go("Today");
    expect(screen.getByText("Nothing planned today").closest("[hidden]")).toBeNull();
  });
});

describe("AppShell: skeletons while data loads", () => {
  const never = () => new Promise<Response>(() => undefined);
  it.each([
    ["/roadmap", "GET /api/plan"],
    ["/roadmap/edit", "GET /api/plan"],
    ["/learn/topics", "GET /api/plan"],
    ["/learn/review", `GET /api/revision/due?date=${isoToday()}`],
    ["/career", "GET /api/applications"],
    ["/chat/efefefef-efef-4fef-8fef-000000000001", "GET /api/chat/efefefef-efef-4fef-8fef-000000000001"],
  ])("%s shows a shimmering skeleton until %s answers", async (path, route) => {
    fetchMock = stubFetch({ ...routes(), "GET /api/applications": () => json([]), "GET /api/revision/due": never, [route]: never });
    renderAt(path);
    const skeleton = await waitFor(() => {
      const found = [...screen.getByRole("main").querySelectorAll('.skeleton-card[aria-busy="true"]')].find((el) => !el.closest("[hidden]"));
      expect(found?.querySelector(".sk-line")).toBeTruthy();
      return found as HTMLElement;
    });
    expect(skeleton.querySelectorAll(".sk-line").length).toBeGreaterThan(1);
    expect(within(skeleton).getByText("Loading")).toBeDefined();
  });
});

describe("AppShell: approved assistant changes", () => {
  it("approving a roadmap change in chat opens Customize with fresh data and says what changed", async () => {
    const conversation = conversationJson({ title: "Shift my plan" });
    const proposal = roadmapProposalJson([{ op: "set_start_date", startDate: "2026-12-07" }], { payload: { summary: "Start the roadmap on 7 December", ops: [{ op: "set_start_date", startDate: "2026-12-07" }] } });
    fetchMock = stubFetch({
      ...routes(),
      "GET /api/chat": () => json([conversation]),
      [`GET /api/chat/${conversation.id}`]: () => json(chatThreadJson(conversation, [], [proposal])),
      [`POST /api/proposals/${PROPOSAL_ID}/approve`]: () => json({ ...proposal, status: "approved", decidedAt: "2026-12-04T04:00:00.000Z" }),
    });
    renderAt(`/chat/${conversation.id}`);
    fireEvent.click(await main().findByRole("button", { name: "Approve roadmap" }));
    await waitFor(() => expect(window.location.pathname).toBe("/roadmap/edit"), { timeout: 3000 });
    expect(heading()).toBe("Customize");
    const banner = await main().findByRole("status", { name: "Assistant change applied" });
    expect(banner.textContent).toMatch(/Start the roadmap on 7 December/);
    expect(callsTo(fetchMock, "GET", "/api/plan").length).toBeGreaterThan(0);
    go("Today");
    expect(main().queryByRole("status", { name: "Assistant change applied" })).toBeNull();
  });
});

describe("AppShell: background refresh", () => {
  it.each([
    ["a background data refresh", () => window.dispatchEvent(new Event("pgt:data-refreshed"))],
    ["going back to another module and forward again", () => {
      popTo("/career");
      popTo("/chat");
    }],
  ])("keeps the chat draft through %s", async (_label, act) => {
    renderAt("/chat");
    const box = await main().findByRole("textbox", { name: "Message" });
    fireEvent.change(box, { target: { value: "half-typed question" } });
    act();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect((main().getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement).value).toBe("half-typed question");
  });
});

describe("AppShell: top-right chrome", () => {
  it("has only the Appearance button and no Chat panel", () => {
    renderAt("/");
    expect(appearanceButton()).toBeDefined();
    expect(screen.queryAllByRole("button", { name: "Chat" }).filter((button) => !navElement().contains(button))).toHaveLength(0);
    expect(screen.queryByRole("complementary", { name: "Chat" })).toBeNull();
  });

  it.each([
    ["Meta+K", { key: "k", metaKey: true }],
    ["Ctrl+K", { key: "k", ctrlKey: true }],
  ])("%s opens the Chat module", (_how, keys) => {
    renderAt("/career");
    fireEvent.keyDown(document, keys);
    expect(window.location.pathname).toBe("/chat");
    expect(heading()).toBe("Chat");
  });
});

describe("AppShell: appearance popover", () => {
  it("opens under its button with focus inside", () => {
    renderAt("/");
    expect(queryPopover()).toBeNull();
    openAppearance();
    expect(appearanceButton().getAttribute("aria-expanded")).toBe("true");
    expect(within(popover()).getByRole("radiogroup", { name: "Theme" })).toBeDefined();
    expect(popover().contains(document.activeElement)).toBe(true);
  });

  it.each([
    ["Theme", "Case File"],
    ["Scene", "Aurora"],
    ["Motion", "Reduced"],
  ])("stays open after choosing %s %s", (group, name) => {
    renderWithAppearance();
    fireEvent.click(within(groupOf(group)).getByRole("radio", { name: exact(name) }));
    expect(queryPopover()).not.toBeNull();
    expect((within(groupOf(group)).getByRole("radio", { name: exact(name) }) as HTMLInputElement).checked).toBe(true);
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(document.activeElement ?? popover(), { key: "Escape" })],
    ["the Appearance button", () => fireEvent.click(appearanceButton())],
  ])("%s closes it and returns focus to the button", async (_how, close) => {
    renderWithAppearance();
    close();
    await waitFor(() => expect(queryPopover()).toBeNull());
    expect(document.activeElement).toBe(appearanceButton());
    expect(appearanceButton().getAttribute("aria-expanded")).toBe("false");
  });

  it("an outside click closes it", async () => {
    renderWithAppearance();
    const outside = screen.getByRole("main");
    fireEvent.pointerDown(outside);
    fireEvent.mouseDown(outside);
    fireEvent.click(outside);
    await waitFor(() => expect(queryPopover()).toBeNull());
  });

  it.each([
    ...modes.map((name) => ["Theme", name]),
    ...scenes.map((name) => ["Scene", name]),
    ...motions.map((name) => ["Motion", name]),
  ])("%s group offers %s", (group, name) => {
    renderWithAppearance();
    expect(within(groupOf(group)).getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it.each([
    ["Theme", modes.length],
    ["Scene", scenes.length],
    ["Motion", motions.length],
  ] as const)("%s group has exactly %s options", (group, count) => {
    renderWithAppearance();
    expect(within(groupOf(group)).getAllByRole("radio")).toHaveLength(count);
  });

  it.each(["Seasonal", "Winter", "Monsoon", "Cosmos", "Spring"])("Scene group no longer offers %s", (name) => {
    renderWithAppearance();
    expect(within(groupOf("Scene")).queryByRole("radio", { name: exact(name) })).toBeNull();
  });

  it("starts with Graphite, Autumn and Full checked and offers no Accent picker", () => {
    renderWithAppearance();
    const radio = (group: string, name: string) => within(groupOf(group)).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Theme", "Graphite").checked).toBe(true);
    expect(within(popover()).queryByRole("group", { name: "Accent" })).toBeNull();
    expect(radio("Scene", "Autumn").checked).toBe(true);
    expect(radio("Motion", "Full").checked).toBe(true);
  });

  it.each([
    ["Scene", ["Autumn"], "data-scene", "autumn"],
    ["Scene", ["Aurora"], "data-scene", "aurora"],
    ["Scene", ["Ocean"], "data-scene", "ocean"],
    ["Scene", ["Ocean", "Calm"], "data-scene", "calm"],
    ["Motion", ["Reduced"], "data-motion", "reduced"],
    ["Motion", ["Off"], "data-motion", "off"],
    ["Motion", ["Off", "Full"], "data-motion", "full"],
  ] as const)("%s choosing %j sets %s to %s", (group, labels, attribute, expected) => {
    renderWithAppearance();
    const radios = within(groupOf(group));
    labels.forEach((label) => fireEvent.click(radios.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute(attribute)).toBe(expected);
    expect((radios.getByRole("radio", { name: exact(labels.at(-1) ?? "") }) as HTMLInputElement).checked).toBe(true);
  });

  it("keeps mode, accent and motion when the scene changes, and saves all three", () => {
    renderWithAppearance();
    const pick = (group: string, name: string) => fireEvent.click(within(groupOf(group)).getByRole("radio", { name: exact(name) }));
    pick("Theme", "Graphite");
    pick("Motion", "Reduced");
    pick("Scene", "Aurora");
    const root = document.documentElement;
    expect([root.getAttribute("data-mode"), root.getAttribute("data-accent"), root.getAttribute("data-motion"), root.getAttribute("data-scene")]).toEqual([
      "dark",
      "mono",
      "reduced",
      "aurora",
    ]);
    expect(JSON.parse(localStorage.getItem("pgt-theme") ?? "null")).toEqual({ look: "graphite", scene: "aurora", motion: "reduced" });
  });

  it.each([
    ["Full", "animated", "1"],
    ["Reduced", "animated", "0.75"],
    ["Off", "still", "1"],
  ] as const)("Motion %s keeps the scene on screen as %s with density %s", (motionName, sceneMode, density) => {
    renderWithAppearance();
    fireEvent.click(within(groupOf("Scene")).getByRole("radio", { name: exact("Aurora") }));
    fireEvent.click(within(groupOf("Motion")).getByRole("radio", { name: exact(motionName) }));
    const layer = document.querySelector("[data-testid='scene-layer']");
    expect(layer?.getAttribute("data-scene-mode")).toBe(sceneMode);
    expect(layer?.getAttribute("data-density")).toBe(density);
    expect(document.querySelector("[data-testid='scene-scrim']")).not.toBeNull();
  });

  it("restores a saved scene and motion on first render", () => {
    localStorage.setItem("pgt-theme", JSON.stringify({ look: "casefile", accent: "azure", scene: "ocean", motion: "off" }));
    renderWithAppearance();
    const radio = (group: string, name: string) => within(groupOf(group)).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Scene", "Ocean").checked).toBe(true);
    expect(radio("Motion", "Off").checked).toBe(true);
  });

  it.each([
    [["Case File"], "light"],
    [["Graphite"], "dark"],
    [["Graphite", "System"], null],
    [["Case File", "System"], null],
    [["Graphite", "Case File"], "light"],
  ])("choosing %j sets data-mode to %s", (labels, expected) => {
    renderWithAppearance();
    const group = within(groupOf("Theme"));
    labels.forEach((label) => fireEvent.click(group.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute("data-mode")).toBe(expected);
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it.each([
    ["Graphite", "mono"],
    ["Case File", "mono"],
    ["Violet", "violet"],
    ["Crimson", "crimson"],
  ])("theme %s gives buttons the %s accent", (look, accent) => {
    renderWithAppearance();
    fireEvent.click(within(groupOf("Theme")).getByRole("radio", { name: exact(look) }));
    expect(document.documentElement.getAttribute("data-accent")).toBe(accent);
  });
});

describe("AppShell: settings page", () => {
  const dataRegion = async () => within(await main().findByRole("region", { name: "Your data" }));

  it.each([
    ["Tracks", () => main().findByRole("heading", { name: "Tracks" })],
    ["AI usage", () => main().findByRole("heading", { name: "AI usage" })],
    ["Passkeys", () => main().findByRole("heading", { name: "Passkeys" })],
    ["Your data", () => main().findByRole("heading", { name: "Your data" })],
    ["Account", () => main().findByRole("heading", { name: "Account" })],
    ["Sign out", () => main().findByRole("button", { name: "Sign out" })],
    ["Download my data", () => main().findByText("Download my data")],
    ["Delete account", () => main().findByText("Delete account")],
  ])("contains %s", async (_label, find) => {
    renderAt("/settings");
    expect(await find()).toBeDefined();
  });

  it("does not hold the appearance controls", async () => {
    renderAt("/settings");
    await main().findByRole("heading", { name: "Your data" });
    expect(screen.queryByRole("radiogroup", { name: "Theme" })).toBeNull();
  });

  it("Download and Delete buttons share the btn-sm size and Delete is danger-styled", async () => {
    renderAt("/settings");
    const data = await dataRegion();
    const download = data.getByRole("button", { name: /^download/i });
    const remove = data.getByRole("button", { name: /^delete/i });
    expect(download.classList.contains("btn-sm")).toBe(true);
    expect(remove.classList.contains("btn-sm")).toBe(true);
    expect(remove.classList.contains("btn-danger")).toBe(true);
    expect(download.classList.contains("btn-danger")).toBe(false);
  });

  it("Sign out uses the same btn-sm size", async () => {
    renderAt("/settings");
    expect((await main().findByRole("button", { name: "Sign out" })).classList.contains("btn-sm")).toBe(true);
  });

  it("Delete opens the confirm-by-email step inline", async () => {
    renderAt("/settings");
    const data = await dataRegion();
    fireEvent.click(data.getByRole("button", { name: /^delete/i }));
    expect(await data.findByRole("textbox", { name: /email/i })).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("AppShell: route changes", () => {
  const stubViewTransition = () => {
    const startViewTransition = vi.fn((callback: () => void) => {
      callback();
      const done = Promise.resolve();
      return { finished: done, ready: done, updateCallbackDone: done, skipTransition: () => undefined };
    });
    Object.defineProperty(document, "startViewTransition", { value: startViewTransition, configurable: true, writable: true });
    return startViewTransition;
  };

  it.each([
    ["full", false],
    ["reduced", false],
    ["off", false],
    ["full", true],
  ] as [Motion, boolean][])("never calls startViewTransition with %s motion and prefers-reduced %s", (motion, prefersReduced) => {
    stubReducedMotion(prefersReduced);
    storeTheme({ motion });
    const startViewTransition = stubViewTransition();
    renderAt("/");
    visit("Learn");
    expect(heading()).toBe("Review");
    visit("Progress");
    go("Career");
    expect(heading()).toBe("Career");
    expect(startViewTransition).not.toHaveBeenCalled();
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
