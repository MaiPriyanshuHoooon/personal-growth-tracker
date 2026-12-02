import { useCallback, useEffect, useState, type ReactNode } from "react";
import { SIGNED_IN_KEY, forgetSession, getSession } from "../lib/api";
import { SignInPage } from "./SignInPage";

type State = "loading" | "out" | "in";

const hinted = (): State => {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === "1" ? "in" : "loading";
  } catch {
    return "loading";
  }
};

const settle = (signedIn: boolean): State => {
  try {
    if (signedIn) localStorage.setItem(SIGNED_IN_KEY, "1");
    else forgetSession();
  } catch {
    void 0;
  }
  return signedIn ? "in" : "out";
};

export const AuthGate = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<State>(hinted);

  const refresh = useCallback(() => {
    getSession().then(
      (session) => setState(settle(session !== null)),
      () => setState((current) => (current === "in" ? "in" : "out")),
    );
  }, []);

  useEffect(refresh, [refresh]);

  if (state === "loading") {
    return (
      <main className="auth" role="status" aria-label="Loading">
        <div className="card auth-card" aria-hidden="true">
          <span className="skeleton skeleton-mark" />
          <span className="skeleton skeleton-title" />
          <span className="skeleton skeleton-field" />
          <span className="skeleton skeleton-field" />
        </div>
      </main>
    );
  }
  return state === "in" ? <>{children}</> : <SignInPage onSignedIn={refresh} />;
};
