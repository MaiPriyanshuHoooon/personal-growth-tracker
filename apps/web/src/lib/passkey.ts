export type PasskeyResult = { status: "ok" } | { status: "error"; message: string };
export type PasskeySummary = { id: string; name: string | null; createdAt: Date };

let client: Promise<Awaited<ReturnType<typeof createClient>>> | undefined;

const createClient = async () => {
  const [{ createAuthClient }, { passkeyClient }] = await Promise.all([import("better-auth/react"), import("@better-auth/passkey/client")]);
  return createAuthClient({ baseURL: `${window.location.origin}/api/auth`, plugins: [passkeyClient()] });
};

const authClient = () => (client ??= createClient());

export const passkeysSupported = (): boolean => typeof window.PublicKeyCredential !== "undefined";

export const listPasskeys = async (): Promise<PasskeySummary[]> => {
  const { data } = await (await authClient()).passkey.listUserPasskeys();
  return (data ?? []).map(({ id, name, createdAt }) => ({ id, name: name ?? null, createdAt: new Date(createdAt ?? 0) }));
};

export const addPasskey = async (): Promise<PasskeyResult> => {
  const { error } = await (await authClient()).passkey.addPasskey();
  return error ? { status: "error", message: error.message ?? "Passkey was not saved." } : { status: "ok" };
};

export const deletePasskey = async (id: string): Promise<void> => {
  await (await authClient()).passkey.deletePasskey({ id });
};

export const signInWithPasskey = async (): Promise<PasskeyResult> => {
  const { error } = await (await authClient()).signIn.passkey();
  return error ? { status: "error", message: error.message ?? "Passkey sign-in failed." } : { status: "ok" };
};
