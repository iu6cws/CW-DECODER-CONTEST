// Temi dell'app (IU6CWS 1.9.0).
import type { STRINGS } from "../i18n";

export type AppTheme = "night" | "green" | "amber" | "day";
export const APP_THEMES: AppTheme[] = ["night", "green", "amber", "day"];

export const themeLabel = (t: (typeof STRINGS)["it"], theme: AppTheme) =>
  theme === "green" ? t.themeGreen : theme === "amber" ? t.themeAmber : theme === "day" ? t.themeDay : t.themeNight;
