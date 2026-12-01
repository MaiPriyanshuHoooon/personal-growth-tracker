import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { AuthGate } from "./components/AuthGate";
import { AppShell } from "./components/AppShell";
import { registerServiceWorker } from "./lib/sw-register";
import { startTickSync } from "./lib/api";
import "./styles.css";

void registerServiceWorker(import.meta.env);
startTickSync();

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
