import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PasskeysCard } from "./PasskeysCard";
import { addPasskey, deletePasskey, listPasskeys, passkeysSupported } from "../lib/passkey";

vi.mock("../lib/passkey", () => ({
  passkeysSupported: vi.fn(),
  listPasskeys: vi.fn(),
  addPasskey: vi.fn(),
  deletePasskey: vi.fn(),
  signInWithPasskey: vi.fn(),
}));

const laptop = { id: "pk-1", name: "MacBook Touch ID", createdAt: new Date("2026-11-01T00:00:00.000Z") };
const phone = { id: "pk-2", name: "Pixel 9", createdAt: new Date("2026-11-20T00:00:00.000Z") };

const passkeyList = () => within(screen.getByRole("list", { name: "Passkeys" }));

const renderCard = async (initial = [laptop]) => {
  vi.mocked(listPasskeys).mockResolvedValue(initial);
  render(<PasskeysCard />);
  await screen.findByRole("heading", { name: "Passkeys" });
  await waitFor(() => expect(listPasskeys).toHaveBeenCalled());
};

beforeEach(() => {
  vi.stubGlobal("PublicKeyCredential", class {});
  vi.mocked(passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("PasskeysCard", () => {
  it("lists the user's passkeys by device name", async () => {
    await renderCard([laptop, phone]);
    await waitFor(() => expect(passkeyList().getAllByRole("listitem")).toHaveLength(2));
    expect(passkeyList().getByText("MacBook Touch ID")).toBeDefined();
    expect(passkeyList().getByText("Pixel 9")).toBeDefined();
  });

  it("says there are no passkeys yet when the list is empty", async () => {
    await renderCard([]);
    expect(await screen.findByText(/no passkeys yet/i)).toBeDefined();
    expect(screen.getByRole("button", { name: "Add a passkey" })).toBeDefined();
  });

  it("adds a passkey through the client and shows the refreshed list", async () => {
    await renderCard([laptop]);
    await screen.findByText("MacBook Touch ID");
    vi.mocked(addPasskey).mockResolvedValue({ status: "ok" });
    vi.mocked(listPasskeys).mockResolvedValue([laptop, phone]);
    fireEvent.click(screen.getByRole("button", { name: "Add a passkey" }));
    await waitFor(() => expect(addPasskey).toHaveBeenCalledTimes(1));
    expect(await passkeyList().findByText("Pixel 9")).toBeDefined();
  });

  it.each([
    ["the client reports an error", () => vi.mocked(addPasskey).mockResolvedValue({ status: "error", message: "Passkey was not saved." })],
    ["the client throws", () => vi.mocked(addPasskey).mockRejectedValue(new Error("NotAllowedError"))],
  ])("shows an alert when adding fails because %s", async (_label, arrange) => {
    await renderCard([laptop]);
    await screen.findByText("MacBook Touch ID");
    arrange();
    fireEvent.click(screen.getByRole("button", { name: "Add a passkey" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(passkeyList().getAllByRole("listitem")).toHaveLength(1);
  });

  it("deletes a passkey and removes it from the list", async () => {
    vi.mocked(deletePasskey).mockResolvedValue(undefined);
    await renderCard([laptop, phone]);
    fireEvent.click(await screen.findByRole("button", { name: "Delete MacBook Touch ID" }));
    await waitFor(() => expect(deletePasskey).toHaveBeenCalledWith("pk-1"));
    await waitFor(() => expect(screen.queryByText("MacBook Touch ID")).toBeNull());
    expect(passkeyList().getByText("Pixel 9")).toBeDefined();
  });

  it("shows an alert and keeps the passkey when deleting fails", async () => {
    vi.mocked(deletePasskey).mockRejectedValue(new Error("Not Found"));
    await renderCard([laptop]);
    fireEvent.click(await screen.findByRole("button", { name: "Delete MacBook Touch ID" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(passkeyList().getByText("MacBook Touch ID")).toBeDefined();
  });

  it("renders nothing and calls nothing when the browser has no PublicKeyCredential", async () => {
    vi.stubGlobal("PublicKeyCredential", undefined);
    vi.mocked(passkeysSupported).mockReturnValue(false);
    vi.mocked(listPasskeys).mockResolvedValue([laptop]);
    const { container } = render(<PasskeysCard />);
    await Promise.resolve();
    expect(container.innerHTML).toBe("");
    expect(screen.queryByRole("button", { name: "Add a passkey" })).toBeNull();
    expect(listPasskeys).not.toHaveBeenCalled();
  });
});
