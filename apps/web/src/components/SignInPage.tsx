import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sprout } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { TextField } from "./TextField";
import { signIn, signUp, verifyTotp } from "../lib/api";
import { passkeysSupported, signInWithPasskey } from "../lib/passkey";
import { settle, stagger } from "../lib/motion";

type Mode = "in" | "up" | "code";

const titles: Record<Mode, string> = { in: "Sign in", up: "Create account", code: "Verification" };
const submitLabels: Record<Mode, string> = { in: "Sign in", up: "Create account", code: "Verify" };

export const SignInPage = ({ onSignedIn }: { onSignedIn: () => void }) => {
  const [mode, setMode] = useState<Mode>("in");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  useEffect(() => {
    if (mode === "code") codeRef.current?.focus();
  }, [mode]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "");
    if (mode === "code" && !/^\d{6}$/.test(field("code"))) {
      setError("Enter the 6-digit code.");
      return;
    }
    setBusy(true);
    setError("");
    const result =
      mode === "in"
        ? await signIn(field("email"), field("password"))
        : mode === "up"
          ? await signUp(field("name"), field("email"), field("password"))
          : await verifyTotp(field("code"));
    setBusy(false);
    if (result.status === "ok") onSignedIn();
    else if (result.status === "totp") setMode("code");
    else setError(result.message);
  };

  const passkeySignIn = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await signInWithPasskey();
      if (result.status === "ok") onSignedIn();
      else setError(result.message);
    } catch {
      setError("Passkey sign-in failed. Try again or use your password.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    setMode(mode === "in" ? "up" : "in");
    setError("");
  };

  return (
    <main className="auth">
      <motion.div variants={stagger} initial="hidden" animate="show" className="auth-card-wrap">
        <GlassCard className="auth-card">
          <span aria-hidden="true" className="brand-mark brand-mark-lg">
            <Sprout />
          </span>
          <h1 className="t-title1">{titles[mode]}</h1>
          <form onSubmit={submit} className="auth-form">
            <motion.div
              key={mode === "code" ? "code" : "credentials"}
              initial={{ opacity: 0, x: mode === "code" ? 24 : 0 }}
              animate={{ opacity: 1, x: 0 }}
              transition={settle}
              className="auth-fields"
            >
              {mode === "code" ? (
                <TextField
                  ref={codeRef}
                  name="code"
                  label="6-digit code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                />
              ) : (
                <>
                  {mode === "up" && <TextField name="name" label="Name" autoComplete="name" required />}
                  <TextField name="email" label="Email" type="email" autoComplete="email" required />
                  <TextField
                    name="password"
                    label="Password"
                    type="password"
                    revealable
                    autoComplete={mode === "up" ? "new-password" : "current-password"}
                    required
                  />
                </>
              )}
            </motion.div>
            <div aria-live="polite" className="auth-status">
              {error && (
                <p ref={errorRef} tabIndex={-1} className="field-error t-subhead">
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" disabled={busy} className="btn-block">
              {submitLabels[mode]}
            </Button>
          </form>
          {mode === "in" && passkeysSupported() && (
            <Button disabled={busy} onClick={passkeySignIn} className="btn-block btn-quiet">
              Sign in with a passkey
            </Button>
          )}
          {mode !== "code" && (
            <button type="button" onClick={toggle} className="link-btn">
              {mode === "in" ? "Create account" : "Sign in instead"}
            </button>
          )}
        </GlassCard>
      </motion.div>
    </main>
  );
};
