import { useEffect, useState } from "react";
import { Button } from "../components/Button";
import { GlassCard } from "../components/GlassCard";
import { deleteAccount, downloadExport, getSession } from "../lib/api";

export const DataCard = () => {
  const [email, setEmail] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getSession().then(
      (session) => setEmail(session?.user.email ?? null),
      () => setEmail(null),
    );
  }, []);

  const download = async () => {
    setMessage("");
    setBusy(true);
    try {
      const { blob, filename } = await downloadExport();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("Couldn't download your data. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setMessage("");
    setBusy(true);
    try {
      await deleteAccount(typed);
      window.location.reload();
    } catch {
      setMessage("Couldn't delete your account. Try again.");
      setBusy(false);
    }
  };

  return (
    <GlassCard className="stack-lg" label="Your data">
      <div className="card-head">
        <h2 className="t-headline">Your data</h2>
        <Button className="btn-quiet" disabled={busy} onClick={download}>
          Download my data
        </Button>
      </div>
      {!confirming ? (
        <Button className="btn-quiet btn-danger" onClick={() => setConfirming(true)}>
          Delete account
        </Button>
      ) : (
        <div className="stack">
          <p className="t-subhead c-2">This permanently deletes your account and all your data. Download your data first.</p>
          <label className="field">
            <span className="field-label t-subhead">{`Type ${email ?? "your email"} to confirm your email`}</span>
            <input
              className="field-control"
              type="text"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          <Button className="btn-danger" disabled={busy || email === null || typed !== email} onClick={remove}>
            Delete my account
          </Button>
        </div>
      )}
      {message && (
        <p role="alert" className="field-error t-subhead">
          {message}
        </p>
      )}
    </GlassCard>
  );
};
