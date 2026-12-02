import { Button } from "../components/Button";
import { GlassCard } from "../components/GlassCard";
import { PasskeysCard } from "../components/PasskeysCard";
import { TracksPage } from "../components/TracksPage";
import { signOut } from "../lib/api";
import { passkeysSupported } from "../lib/passkey";
import { AiUsageCard } from "./AiUsageCard";
import { DataCard } from "./DataCard";
import { SettingsRow } from "./SettingsRow";
import "./settings.css";

export const SettingsPage = () => (
  <div className="stack settings">
    <TracksPage />
    <GlassCard className="settings-group" label="AI usage">
      <h2 className="t-headline">AI usage</h2>
      <AiUsageCard />
    </GlassCard>
    {passkeysSupported() ? (
      <PasskeysCard />
    ) : (
      <GlassCard className="settings-group" label="Passkeys">
        <h2 className="t-headline">Passkeys</h2>
        <SettingsRow label="Not available" detail="This browser doesn't support passkeys." />
      </GlassCard>
    )}
    <DataCard />
    <GlassCard className="settings-group" label="Account">
      <h2 className="t-headline">Account</h2>
      <SettingsRow label="Sign out" detail="End your session on this device.">
        <Button className="btn-quiet btn-sm" onClick={() => void signOut().then(() => window.location.reload())}>
          Sign out
        </Button>
      </SettingsRow>
    </GlassCard>
  </div>
);
