import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { AuthGate } from "./components/AuthGate";
import { AppShell } from "./components/AppShell";
import "./styles.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <MotionConfig reducedMotion="user">
        <AuthGate>
          <AppShell />
        </AuthGate>
      </MotionConfig>
    </StrictMode>,
  );
}
