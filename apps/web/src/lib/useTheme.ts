import { useEffect, useState } from "react";
import { loadTheme, themeChangeEvent, type Theme } from "./theme";

export const useTheme = () => {
  const [theme, setTheme] = useState<Theme>(loadTheme);

  useEffect(() => {
    const onChange = (event: Event) => setTheme((event as CustomEvent<Theme>).detail);
    window.addEventListener(themeChangeEvent, onChange);
    return () => window.removeEventListener(themeChangeEvent, onChange);
  }, []);

  return theme;
};
