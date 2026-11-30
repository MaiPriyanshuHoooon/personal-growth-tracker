import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "@better-auth/passkey/client";

export type PasskeyResult = { status: "ok" } | { status: "error"; message: string };
export type PasskeySummary = { id: string; name: string | null; createdAt: Date };

const authClient = createAuthClient({ baseURL: `${window.location.origin}/api/auth`, plugins: [passkeyClient()] });

export const passkeysSupported = (): boolean => typeof window.PublicKeyCredential !== "undefined";

export const listPasskeys = async (): Promise<PasskeySummary[]> => {
  const { data } = await authClient.passkey.listUserPasskeys();
  return (data ?? []).map(({ id, name, createdAt }) => ({ id, name: name ?? null, createdAt: new Date(createdAt ?? 0) }));
};

export const addPasskey = async (): Promise<PasskeyResult> => {
  const { error } = await authClient.passkey.addPasskey();
  return error ? { status: "error", message: error.message ?? "Passkey was not saved." } : { status: "ok" };
};

export const deletePasskey = async (id: string): Promise<void> => {
  await authClient.passkey.deletePasskey({ id });
};

export const signInWithPasskey = async (): Promise<PasskeyResult> => {
  const { error } = await authClient.signIn.passkey();
  return error ? { status: "error", message: error.message ?? "Passkey sign-in failed." } : { status: "ok" };
};
