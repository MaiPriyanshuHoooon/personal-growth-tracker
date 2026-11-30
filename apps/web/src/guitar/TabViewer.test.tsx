import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const alphaTab = vi.hoisted(() => ({
  loaded: vi.fn(),
  constructed: [] as unknown[][],
  tex: vi.fn(),
  load: vi.fn(),
  destroy: vi.fn(),
}));

vi.mock("@coderline/alphatab", () => {
  alphaTab.loaded();
  class AlphaTabApi {
    tex = alphaTab.tex;
    load = alphaTab.load;
    destroy = alphaTab.destroy;
    constructor(...args: unknown[]) {
      alphaTab.constructed.push(args);
    }
  }
  return { AlphaTabApi, default: { AlphaTabApi } };
});

const ALPHATEX = "\\title \"Riff\" . 3.3 5.3 7.3 | 5.2 7.2";

const renderViewer = async () => {
  const { TabViewer } = await import("./TabViewer");
  return render(<TabViewer />);
};

const open = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Open tab viewer" }));
  await screen.findByLabelText("alphaTex");
  await waitFor(() => expect(alphaTab.constructed).toHaveLength(1));
};

beforeEach(() => {
  vi.resetModules();
  alphaTab.loaded.mockClear();
  alphaTab.tex.mockClear();
  alphaTab.load.mockClear();
  alphaTab.destroy.mockClear();
  alphaTab.constructed.length = 0;
});

afterEach(() => {
  cleanup();
});

describe("TabViewer: lazy loading", () => {
  it("does not import alphaTab until the viewer is opened", async () => {
    await renderViewer();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(alphaTab.loaded).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("alphaTex")).toBeNull();
  });

  it("imports alphaTab once when Open tab viewer is clicked", async () => {
    await renderViewer();
    await open();
    expect(alphaTab.loaded).toHaveBeenCalledTimes(1);
  });

  it("mounts alphaTab on the viewer surface with fonts served from /alphatab/", async () => {
    await renderViewer();
    await open();
    const [element, settings] = alphaTab.constructed[0]!;
    expect(element).toBe(screen.getByRole("figure", { name: "Rendered tab" }));
    expect(settings).toMatchObject({ core: { fontDirectory: expect.stringMatching(/^\/alphatab\//) } });
  });

  it("destroys the alphaTab instance on unmount", async () => {
    const view = await renderViewer();
    await open();
    view.unmount();
    expect(alphaTab.destroy).toHaveBeenCalledTimes(1);
  });
});

describe("TabViewer: sources", () => {
  it("renders typed alphaTex into the viewer", async () => {
    await renderViewer();
    await open();
    fireEvent.change(screen.getByLabelText("alphaTex"), { target: { value: ALPHATEX } });
    fireEvent.click(screen.getByRole("button", { name: "Render tab" }));
    await waitFor(() => expect(alphaTab.tex).toHaveBeenCalledWith(ALPHATEX));
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
  ])("does not render %s alphaTex", async (_label, text) => {
    await renderViewer();
    await open();
    fireEvent.change(screen.getByLabelText("alphaTex"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Render tab" }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(alphaTab.tex).not.toHaveBeenCalled();
  });

  it("accepts Guitar Pro files only", async () => {
    await renderViewer();
    await open();
    const input = screen.getByLabelText("Guitar Pro file") as HTMLInputElement;
    expect(input.type).toBe("file");
    expect(input.accept.split(",").map((s) => s.trim()).sort()).toEqual([".gp", ".gp5", ".gpx"]);
  });

  it("loads a chosen Guitar Pro file into the viewer", async () => {
    await renderViewer();
    await open();
    const bytes = new Uint8Array([80, 75, 3, 4]);
    const file = new File([bytes], "riff.gp", { type: "application/octet-stream" });
    fireEvent.change(screen.getByLabelText("Guitar Pro file"), { target: { files: [file] } });
    await waitFor(() => expect(alphaTab.load).toHaveBeenCalledTimes(1));
    const loaded = alphaTab.load.mock.calls[0]![0] as ArrayBuffer | Uint8Array;
    expect(Array.from(new Uint8Array(loaded instanceof Uint8Array ? loaded.buffer : loaded))).toEqual([80, 75, 3, 4]);
  });
});
