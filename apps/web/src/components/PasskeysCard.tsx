import { useEffect, useState } from "react";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { SettingsRow } from "../settings/SettingsRow";
import { addPasskey, deletePasskey, listPasskeys, passkeysSupported, type PasskeySummary } from "../lib/passkey";

export const PasskeysCard = () => {
  const supported = passkeysSupported();
  const [passkeys, setPasskeys] = useState<PasskeySummary[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supported) return;
    listPasskeys().then(setPasskeys, () => setMessage("Couldn't load your passkeys. Try again in a moment."));
  }, [supported]);

  if (!supported) return null;

  const add = async () => {
    setMessage("");
    setBusy(true);
    try {
      const result = await addPasskey();
      if (result.status === "ok") setPasskeys(await listPasskeys());
      else setMessage(result.message);
    } catch {
      setMessage("Couldn't add the passkey. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setMessage("");
    try {
      await deletePasskey(id);
      setPasskeys((current) => current?.filter((passkey) => passkey.id !== id) ?? null);
    } catch {
      setMessage("Couldn't delete the passkey. Try again.");
    }
  };

  return (
    <GlassCard className="stack-lg" label="Passkeys">
      <h2 className="t-headline">Passkeys</h2>
      {passkeys?.length === 0 && (
        <p role="status" className="t-subhead c-2">
          No passkeys yet. Add one to sign in without a password.
        </p>
      )}
      {passkeys && passkeys.length > 0 && (
        <ul aria-label="Passkeys" className="rows">
          {passkeys.map((passkey) => {
            const name = passkey.name ?? "Unnamed passkey";
            return (
              <li key={passkey.id} className="track-row">
                <span className="t-body track-name">{name}</span>
                <Button className="btn-sm" aria-label={`Delete ${name}`} onClick={() => remove(passkey.id)}>
                  Delete
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <SettingsRow label="Add passkey" detail="Sign in without a password.">
        <Button className="btn-quiet btn-sm" disabled={busy} onClick={add}>
          Add a passkey
        </Button>
      </SettingsRow>
      {message && (
        <p role="alert" className="field-error t-subhead">
          {message}
        </p>
      )}
    </GlassCard>
  );
};
