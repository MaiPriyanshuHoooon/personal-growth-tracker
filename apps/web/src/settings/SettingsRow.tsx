import type { ReactNode } from "react";

export const SettingsRow = ({ label, detail, children }: { label: string; detail?: string; children?: ReactNode }) => (
  <div className="settings-row">
    <div className="settings-row-text">
      <p className="t-body">{label}</p>
      {detail && <p className="t-footnote c-2">{detail}</p>}
    </div>
    {children}
  </div>
);
