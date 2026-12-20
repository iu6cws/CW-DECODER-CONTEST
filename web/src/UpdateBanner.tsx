// Avviso di nuova versione (CW DECODER CONTEST 2.0.0): barra in alto con
// Scarica, Più tardi e Salta questa versione.
import { useState } from "react";
import { STRINGS, type Language } from "./i18n";
import { usePersistedState } from "./hooks/usePersistedState";
import type { UpdateInfo } from "./hooks/useStation";

const isString = (v: unknown): v is string => typeof v === "string";

export function UpdateBanner({ language, update }: { language: Language; update: UpdateInfo | null }) {
  const t = STRINGS[language];
  const [skipped, setSkipped] = usePersistedState<string>("update.skip", "", isString);
  const [later, setLater] = useState("");
  if (!update || skipped === update.version || later === update.version) return null;
  return (
    <div className="update-banner" role="status">
      <span className="update-banner-icon" aria-hidden="true">⬆</span>
      <div className="update-banner-text">
        <b>{t.updateBannerTitle.replace("{V}", update.version)}</b>
        <span>{t.updateBannerText.replace("{C}", update.current)}</span>
      </div>
      <a className="update-banner-btn update-banner-go" href={update.url} target="_blank" rel="noreferrer">
        {t.updateDownload} ↗
      </a>
      <button type="button" className="update-banner-btn" onClick={() => setLater(update.version)}>
        {t.updateLater}
      </button>
      <button type="button" className="update-banner-btn update-banner-skip" onClick={() => setSkipped(update.version)}>
        {t.updateSkip}
      </button>
    </div>
  );
}
