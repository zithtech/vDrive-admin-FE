import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";
/** What the admin chose; "system" follows the computer's light / dark setting. */
export type ThemeMode = Theme | "system";

interface ThemeContextType {
  /** The theme actually shown. */
  theme: Theme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  isDarkMode: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const systemDark = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("theme");
    return saved === "dark" || saved === "light" || saved === "system" ? saved : "light";
  });
  const [osDark, setOsDark] = useState<boolean>(systemDark);

  // Follow the computer's setting live while in "system" mode.
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setOsDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const theme: Theme = mode === "system" ? (osDark ? "dark" : "light") : mode;

  useEffect(() => {
    localStorage.setItem("theme", mode);
  }, [mode]);

  useEffect(() => {
    // Also on body for some antd portals.
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.body.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // The header switch picks the opposite of what's on screen.
  const toggleTheme = () => setMode(theme === "light" ? "dark" : "light");

  return <ThemeContext.Provider value={{ theme, mode, setMode, toggleTheme, isDarkMode: theme === "dark" }}>{children}</ThemeContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
