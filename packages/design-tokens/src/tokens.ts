export const modes = {
  light: {
    background: "#F5F5F7",
    surface: "#FFFFFF",
    text: "#1D1D1F",
    textSecondary: "#6E6E73",
    separator: "#D2D2D7",
    shadow: "0 8px 24px rgb(0 0 0 / 0.08)",
  },
  dark: {
    background: "#1C1C1E",
    surface: "#2C2C2E",
    text: "#F5F5F7",
    textSecondary: "#A1A1A6",
    separator: "#48484A",
    shadow: "0 8px 24px rgb(0 0 0 / 0.4)",
  },
} as const;

export const radius = { sm: 12, md: 16, lg: 20 } as const;

export const space = 8;

export const accents = {
  ember: { from: "#FF8A3D", to: "#F26A3A", onAccent: "#1D1D1F" },
  spruce: { from: "#27805C", to: "#1F5F45", onAccent: "#FFFFFF" },
  crimson: { from: "#D63B44", to: "#C81E3A", onAccent: "#FFFFFF" },
  violet: { from: "#A64BD8", to: "#5E5CE6", onAccent: "#FFFFFF" },
  azure: { from: "#64D2FF", to: "#0A84FF", onAccent: "#1D1D1F" },
} as const;

const luminance = (hex: string) => {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

export const contrastRatio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
