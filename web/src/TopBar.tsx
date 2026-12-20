// Barra in alto a moduli (IU6CWS 1.9.0): avvio, modalità, frequenza della
// radio, S-meter, HamNoise, ora UTC, comandi e impostazioni.
import type { ReactNode } from "react";
import { STRINGS, type Language } from "./i18n";
import { formatMhz } from "./hooks/useKeyer";
import { sLabel, type RigInfo } from "./hooks/useCat";
import { UtcClock } from "./UtcClock";

type NrMode = "off" | "listen" | "all";

type TopBarProps = {
  language: Language;
  appName: string;
  isMac: boolean;
  running: boolean;
  runDisabled: boolean;
  onToggleRun: () => void;
  showRun: boolean;
  mode: "normal" | "pileup" | "benchmark";
  setMode: (mode: "normal" | "pileup") => void;
  rig: RigInfo | null;
  logName: string;
  hasRadioSource: boolean;
  nrMode: NrMode;
  setNrMode: (mode: NrMode) => void;
  status: { text: string; kind: "idle" | "live" | "error" };
  progress?: ReactNode;
  notices?: ReactNode;
  panelOpen: boolean;
  togglePanel: () => void;
  /** Pagine delle impostazioni, nella barra quando le impostazioni sono aperte (2.0.0). */
  tabs?: { id: string; label: string; icon: string }[];
  activeTab?: string;
  onTab?: (id: string) => void;
  openPalette: () => void;
  /** Finestra Log / DX cluster in modalità QSO normale (2.0.1). */
  dock?: { on: boolean; toggle: () => void };
};

const SEGMENT_S = [1, 3, 5, 7, 9];

/** S-meter a barra: S0-S9 a sinistra (verde), +10…+60 a destra (ambra). */
function SMeter({ db }: { db: number }) {
  // S0..S9 occupano il 60% della barra, +60 il resto
  const pos = db <= 0 ? ((db + 54) / 54) * 60 : 60 + (Math.min(db, 60) / 60) * 40;
  return (
    <div className="smeter" title={`${sLabel(db)} (${db >= 0 ? "+" : ""}${Math.round(db)} dB)`}>
      <div className="smeter-track">
        <div className="smeter-fill" style={{ width: `${Math.max(0, Math.min(100, pos))}%` }} />
        {SEGMENT_S.map((s) => (
          <span key={s} className="smeter-mark" style={{ left: `${(s / 9) * 60}%` }} />
        ))}
        {[20, 40].map((d) => (
          <span key={d} className="smeter-mark smeter-mark-over" style={{ left: `${60 + (d / 60) * 40}%` }} />
        ))}
      </div>
      <span className="smeter-value">{sLabel(db)}</span>
    </div>
  );
}

export function TopBar(props: TopBarProps) {
  const t = STRINGS[props.language];
  const { rig } = props;
  const mod = props.isMac ? "⌘" : "Ctrl+";
  return (
    <header className="bar">
      <img src="/icon.svg" alt="" aria-hidden="true" className="bar-icon" />
      <span className="bar-brand">{props.appName}</span>

      {props.showRun && (
        <button
          type="button"
          className={`run${props.running ? " run-on" : ""}`}
          onClick={props.onToggleRun}
          disabled={props.runDisabled}
          title={`${mod}E`}
        >
          {props.running ? t.stop : t.start}
        </button>
      )}

      {props.mode !== "benchmark" && (
        <div className="bar-module">
          <span className="bar-caption">{t.modeCaption}</span>
          <div className="seg" role="radiogroup" aria-label={t.modeCaption}>
            {(["normal", "pileup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={props.mode === m}
                className={`seg-btn${props.mode === m ? " seg-on" : ""}`}
                onClick={() => props.setMode(m)}
                title={`${mod}${m === "normal" ? 1 : 2}`}
              >
                {m === "normal" ? t.modeNormal : t.pileupLabel}
              </button>
            ))}
          </div>
        </div>
      )}

      {props.hasRadioSource && (
        <div className="bar-module bar-freq" title={rig ? (rig.viaCat ? "CAT" : rig.app || props.logName) : undefined}>
          <span className="bar-caption">{t.freqCaption}</span>
          {rig ? (
            <span className="freq">
              <span className="freq-value">{formatMhz(rig.mhz)}</span>
              <span className="freq-tags">
                {rig.band && <span className="freq-tag">{rig.band}</span>}
                {rig.mode && <span className="freq-tag">{rig.mode}</span>}
                {rig.viaCat && <span className="freq-tag freq-tag-cat">{t.radioViaCat}</span>}
              </span>
            </span>
          ) : (
            <span className="freq freq-none">{t.radioOff}</span>
          )}
        </div>
      )}

      {rig?.sDb != null && (
        <div className="bar-module bar-smeter">
          <span className="bar-caption">{t.sMeterCaption}</span>
          <SMeter db={rig.sDb} />
        </div>
      )}

      {props.mode !== "benchmark" && (
        <div className="bar-module bar-nr">
          <span className="bar-caption">{t.nrCaption}</span>
          <div className="seg" role="radiogroup" aria-label={t.nrCaption}>
            {(["off", "listen", "all"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={props.nrMode === m}
                className={`seg-btn${props.nrMode === m ? " seg-on" : ""}`}
                onClick={() => props.setNrMode(m)}
                title={m === "off" ? t.nrOff : m === "listen" ? t.nrListen : t.nrAll}
              >
                {m === "off" ? t.nrOffShort : m === "listen" ? t.nrListenShort : t.nrAllShort}
              </button>
            ))}
          </div>
        </div>
      )}

      {props.tabs && props.onTab ? (
        <nav className="bar-tabs" role="tablist" aria-label={t.settings}>
          {props.tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={props.activeTab === tab.id}
              className={`bar-tab${props.activeTab === tab.id ? " bar-tab-on" : ""}`}
              onClick={() => props.onTab?.(tab.id)}
            >
              <span className="bar-tab-icon" aria-hidden="true">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </nav>
      ) : null}
      <span className={`status status-${props.status.kind}${props.tabs ? " status-compact" : ""}`} title={props.status.text}>
        <span className="status-dot" aria-hidden="true" />
        <span className="status-text">{props.status.text}</span>
      </span>
      {props.progress}
      <div className="bar-spacer" />
      {props.notices}
      {props.dock && (
        <button
          type="button"
          className={`ghost bar-icon-btn bar-dock-btn${props.dock.on ? " bar-settings-on" : ""}`}
          onClick={props.dock.toggle}
          aria-pressed={props.dock.on}
          title={`${props.dock.on ? t.qdHide : t.qdShow} (${mod}D)`}
        >
          <span aria-hidden="true">☰</span>
          <span className="bar-settings-label">{t.qdButton}</span>
        </button>
      )}
      <a
        className="coffee-btn"
        href="https://ko-fi.com/iu6cws"
        target="_blank"
        rel="noreferrer"
        title={t.coffeeTitle}
      >
        <span aria-hidden="true">☕</span>
        <span className="coffee-label">{t.coffee}</span>
      </a>
      <UtcClock />
      <button type="button" className="ghost bar-icon-btn" onClick={props.openPalette} title={`${t.paletteTitle} (${mod}K)`}>
        <span aria-hidden="true">⌕</span>
        <kbd className="bar-kbd">{mod}K</kbd>
      </button>
      <button
        type="button"
        className={`ghost bar-icon-btn bar-settings-btn${props.panelOpen ? " bar-settings-on" : ""}`}
        onClick={props.togglePanel}
        aria-pressed={props.panelOpen}
        title={`${t.settings} (${mod},)`}
      >
        <span aria-hidden="true">⚙</span>
        <span className="bar-settings-label">{t.settings}</span>
      </button>
    </header>
  );
}
