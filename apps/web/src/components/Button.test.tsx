import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Button } from "./Button";

afterEach(cleanup);

describe("Button", () => {
  it.each([
    ["is a native button", (button: HTMLElement) => expect(button.tagName).toBe("BUTTON")],
    ["defaults to type button", (button: HTMLElement) => expect(button.getAttribute("type")).toBe("button")],
    ["has no liquid glass classes", (button: HTMLElement) => expect(button.className).not.toMatch(/liquid/)],
    ["has no refraction filter reference", (button: HTMLElement) => expect(button.outerHTML).not.toMatch(/lg-refract|url\(#/)],
    ["keeps the btn class and extra classes", (button: HTMLElement) => expect(button.className.split(/\s+/)).toEqual(expect.arrayContaining(["btn", "btn-quiet"]))],
  ])("%s", (_label, check) => {
    render(<Button className="btn-quiet">Go</Button>);
    check(screen.getByRole("button", { name: "Go" }));
  });
});
