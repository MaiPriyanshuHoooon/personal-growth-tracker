import { useCallback, useEffect, useState, type ReactNode } from "react";
import { getSession } from "../lib/api";
import { SignInPage } from "./SignInPage";

type State = "loading" | "out" | "in";

export const AuthGate = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<State>("loading");

  const refresh = useCallback(() => {
    getSession().then(
      (session) => setState(session ? "in" : "out"),
      () => setState("out"),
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
