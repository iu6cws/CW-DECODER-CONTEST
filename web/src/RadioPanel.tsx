// Pannello radio in alto (IU6CWS 2.0.0): frontale in stile Yaesu, Icom o
// Kenwood con S-meter analogico, display del VFO, manopola di sintonia e
// pulsanti 3D per banda, modo, VFO A/B, filtro, potenza e antenna.
// Tutti i comandi passano dal CAT (app/cat.js, metodo command).
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { RotorMap, type RotorConfig, type RotorTarget } from "./RotorMap";
import { findModel } from "./radioModels";
import { STRINGS, type CatCommand, type CatState, type Language } from "./i18n";
import { bandOf, catBridge, sLabel, useCatState } from "./hooks/useCat";
import { usePersistedState } from "./hooks/usePersistedState";

export type RadioTheme = "yaesu" | "icom" | "kenwood";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isBandMemory = (v: unknown): v is Record<string, number> =>
  Boolean(v) && typeof v === "object" && Object.values(v as object).every((x) => typeof x === "number");

const BANDS = ["160M", "80M", "60M", "40M", "30M", "20M", "17M", "15M", "12M", "10M", "6M"] as const;
const MODES = ["CW", "CW-R", "USB", "LSB"] as const;
const STEPS = [10, 50, 100, 1000] as const;
const CW_WIDTHS = [250, 500, 1000];

/** 14.025.10 come sul display della radio. */
function splitFreq(mhz: number) {
  const hz = Math.round(mhz * 1e6);
  const m = Math.floor(hz / 1e6);
  const k = Math.floor((hz % 1e6) / 1e3);
  const h = Math.floor((hz % 1e3) / 10);
  return { m: String(m), k: String(k).padStart(3, "0"), h: String(h).padStart(2, "0") };
}

// ------------------------------------------------------------- S-meter
// Scale dello strumento (2.0.0), una per stile:
// - "ftdx101": come la FTDX101MP (foto di IU6CWS): S9 a metà arco, +60 dB in
//   fondo; sotto la scala PO in watt 0-250, a radice quadrata.
// - "ts890": come la Kenwood TS-890 (foto di IU6CWS): S9 a metà, PO 0-150 W
//   con 50 W a metà arco.
// - "generic" (Icom): S9 al 60% e PO in % del fondo scala, come l'IC-7300.
type MeterScale = "ftdx101" | "ts890" | "generic";
type ScaleDef = {
  s9: number; // posizione di S9 (0-1)
  end: number; // posizione di +60 dB
  po: number[]; // valori scritti sulla scala PO
  poMax: number; // fondo scala PO (W o %)
  poStart: number; // posizione di 0 W
  poSpan: number; // arco da 0 al fondo scala
  poExp: number; // posizione = (W / fondo)^poExp
  unit: "W" | "%";
};
const SCALES: Record<MeterScale, ScaleDef> = {
  ftdx101: { s9: 0.487, end: 0.973, po: [0, 10, 50, 100, 150, 200, 250], poMax: 250, poStart: 0.06, poSpan: 0.88, poExp: 0.5, unit: "W" },
  ts890: { s9: 0.49, end: 0.95, po: [0, 10, 25, 50, 100, 150], poMax: 150, poStart: 0.1, poSpan: 0.86, poExp: 0.65, unit: "W" },
  generic: { s9: 0.6, end: 1, po: [0, 25, 50, 75, 100], poMax: 100, poStart: 0, poSpan: 1, poExp: 1, unit: "%" },
};
// Arco ampio e piatto come sugli strumenti delle radio: il perno della
// lancetta sta sotto la finestra.
const VB_W = 260;
const VB_H = 140;
const SWEEP = 64; // gradi totali dell'arco
const R = 188; // raggio della scala S
const PO_R = 160; // raggio della scala PO, sotto la S
const CX = VB_W / 2;
const CY = 228;

/** Posizione 0-1 dell'S-meter. */
function sFraction(db: number, scale: MeterScale) {
  const { s9, end } = SCALES[scale];
  return db <= 0 ? Math.max(0, ((db + 54) / 54) * s9) : s9 + (Math.min(db, 60) / 60) * (end - s9);
}
/** Posizione 0-1 dello strumento PO; po = lettura della radio in % del fondo scala. */
function poFraction(po: number, scale: MeterScale) {
  const d = SCALES[scale];
  return d.poStart + Math.max(0, Math.min(1, po / 100)) * d.poSpan;
}
/** Valore letto sulla scala PO (W o %) dalla lettura della radio. */
function poValue(po: number, scale: MeterScale) {
  const d = SCALES[scale];
  const r = Math.max(0, Math.min(1, po / 100));
  return Math.round(d.poMax * Math.pow(r, 1 / d.poExp));
}

function polar(fraction: number, radius: number) {
  const a = ((-SWEEP / 2 + fraction * SWEEP) * Math.PI) / 180;
  return { x: CX + radius * Math.sin(a), y: CY - radius * Math.cos(a) };
}

function arcPath(from: number, to: number, radius: number) {
  const a = polar(from, radius);
  const b = polar(to, radius);
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${radius} ${radius} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function scaleMarks(scale: MeterScale) {
  const d = SCALES[scale];
  const sMarks = [1, 3, 5, 7, 9].map((n) => ({ label: String(n), f: sFraction(n * 6 - 54, scale), over: false }));
  const over = [20, 40, 60].map((v) => ({ label: `+${v}`, f: sFraction(v, scale), over: true }));
  const minor = Array.from({ length: 10 }, (_, n) => sFraction(n * 6 - 54, scale));
  const po = d.po.map((v) => ({ label: String(v), f: d.poStart + Math.pow(v / d.poMax, d.poExp) * d.poSpan }));
  return { s: sMarks, over, minor, po, s9: d.s9, end: d.end };
}

function AnalogMeter({
  db,
  tx,
  po,
  scale,
}: {
  db: number | null;
  tx: boolean;
  po: number | null;
  scale: MeterScale;
}) {
  // l'ago scende piano e sale svelto, come uno strumento vero
  const [shown, setShown] = useState(db ?? -54);
  useEffect(() => {
    if (db == null) return;
    setShown((prev) => (db > prev ? db : prev + (db - prev) * 0.5));
  }, [db]);
  const marks = scaleMarks(scale);
  // in trasmissione l'ago segue la potenza in uscita (PO)
  const f = tx ? poFraction(po ?? 0, scale) : db == null ? 0 : sFraction(shown, scale);
  const angle = -SWEEP / 2 + f * SWEEP;

  // lettura in W (Yaesu, Kenwood) o % (Icom)
  const def = SCALES[scale];
  const poText = (v: number) => `${poValue(v, scale)}${def.unit === "W" ? " W" : "%"}`;
  // senza lettura PO dalla radio si scrive "—", non 0
  const reading = tx ? (po == null ? "PO —" : `PO ${poText(po)}`) : db == null ? "—" : sLabel(db);

  return (
    <div className={`rp-meter rp-meter-${scale}${tx ? " rp-meter-tx" : ""}`} title={reading}>
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} role="img" aria-label={tx ? reading : `S-meter ${reading}`}>
        <defs>
          <radialGradient id={`rp-meter-glow-${scale}`} cx="50%" cy="100%" r="90%">
            <stop offset="0%" stopColor="var(--rp-meter-hi)" />
            <stop offset="100%" stopColor="var(--rp-meter-bg)" />
          </radialGradient>
          <clipPath id={`rp-meter-clip-${scale}`}>
            <rect x="2" y="2" width={VB_W - 4} height={VB_H - 4} rx="10" />
          </clipPath>
        </defs>
        <rect x="2" y="2" width={VB_W - 4} height={VB_H - 4} rx="10" fill={`url(#rp-meter-glow-${scale})`} />
        <g className="rp-s-scale">
          <path d={arcPath(0, marks.s9, R)} className="rp-meter-arc" />
          <path d={arcPath(marks.s9, marks.end, R)} className="rp-meter-arc rp-meter-arc-over" />
          {marks.minor.map((fr, k) => {
            const a = polar(fr, R);
            const b = polar(fr, R - 7);
            return <line key={`s${k}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="rp-meter-tick" />;
          })}
          {[...marks.s, ...marks.over].map((m) => {
            const a = polar(m.f, R);
            const b = polar(m.f, R - 12);
            const t = polar(m.f, R + 10);
            return (
              <g key={m.label} className={m.over ? "rp-meter-over" : undefined}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="rp-meter-tick rp-meter-tick-major" />
                <text x={t.x} y={t.y + 4} textAnchor="middle" className="rp-meter-num">
                  {m.label}
                </text>
              </g>
            );
          })}
          <text x={12} y={52} className="rp-meter-unit">S</text>
          {scale !== "generic" && (
            <text x={VB_W - 10} y={50} textAnchor="end" className="rp-meter-num rp-meter-db">dB</text>
          )}
        </g>
        {/* scala PO interna: si accende in trasmissione */}
        <g className="rp-po-scale">
          <path d={arcPath(marks.po[0].f, marks.po[marks.po.length - 1].f, PO_R)} className="rp-meter-arc rp-po-arc" />
          {marks.po.map((m) => {
            const a = polar(m.f, PO_R);
            const b = polar(m.f, PO_R + 7);
            const t = polar(m.f, PO_R - 11);
            return (
              <g key={`po${m.label}`}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="rp-meter-tick rp-po-tick" />
                <text x={t.x} y={t.y + 3} textAnchor="middle" className="rp-meter-num rp-po-num">
                  {m.label}
                </text>
              </g>
            );
          })}
          <text x={10} y={92} className="rp-meter-unit rp-po-name">PO</text>
          <text x={polar(1, PO_R).x + 12} y={polar(1, PO_R).y + 14} className="rp-meter-num rp-po-name">
            {SCALES[scale].unit}
          </text>
        </g>
        <g className="rp-needles" clipPath={`url(#rp-meter-clip-${scale})`}>
          <g className="rp-needle" style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px` }}>
            <line x1={CX} y1={CY} x2={CX} y2={CY - R - 6} />
          </g>
        </g>
      </svg>
      <span className="rp-meter-read">{reading}</span>
    </div>
  );
}

// ------------------------------------------------------------- manopola
function TuningKnob({
  onTune,
  step,
  onStep,
  title,
  stepLabel,
  disabled,
}: {
  onTune: (steps: number) => void;
  step: number;
  onStep: () => void;
  title: string;
  stepLabel: string;
  disabled: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [angle, setAngle] = useState(0);
  const drag = useRef<{ last: number; acc: number } | null>(null);
  const DEG_PER_STEP = 12;

  const angleAt = (e: ReactPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { last: angleAt(e), acc: 0 };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const now = angleAt(e);
    let delta = now - d.last;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    d.last = now;
    d.acc += delta;
    setAngle((a) => a + delta);
    const steps = Math.trunc(d.acc / DEG_PER_STEP);
    if (steps !== 0) {
      d.acc -= steps * DEG_PER_STEP;
      onTune(steps);
    }
  };
  const onUp = () => {
    drag.current = null;
  };

  // rotella: un passo per scatto
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (disabled) return;
      e.preventDefault();
      const steps = e.deltaY < 0 ? 1 : -1;
      setAngle((a) => a + steps * DEG_PER_STEP);
      onTune(steps);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [disabled, onTune]);

  return (
    <div className="rp-knob-wrap">
      <div
        ref={ref}
        className={`rp-knob${disabled ? " rp-knob-off" : ""}`}
        title={title}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="slider"
        aria-label={title}
        aria-valuenow={0}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "ArrowUp" || e.key === "ArrowRight") onTune(1);
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") onTune(-1);
        }}
      >
        <div className="rp-knob-skirt" />
        <div className="rp-knob-cap" style={{ transform: `rotate(${angle}deg)` }}>
          <span className="rp-knob-dimple" />
        </div>
      </div>
      <button type="button" className="rp-btn rp-btn-mini" onClick={onStep} title={stepLabel}>
        {step >= 1000 ? `${step / 1000} kHz` : `${step} Hz`}
      </button>
    </div>
  );
}

// ------------------------------------------------------------- pulsante 3D
function Btn({
  children,
  on = false,
  onClick,
  title,
  disabled,
  wide = false,
}: {
  children: React.ReactNode;
  on?: boolean;
  onClick: () => void;
  title?: string;
  disabled?: boolean;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      className={`rp-btn${on ? " rp-btn-on" : ""}${wide ? " rp-btn-wide" : ""}`}
      onClick={onClick}
      title={title}
      disabled={disabled}
      aria-pressed={on}
    >
      <span className="rp-led" aria-hidden="true" />
      <span className="rp-btn-label">{children}</span>
    </button>
  );
}

// ------------------------------------------------------------- spia RX/TX
/** Spia verde in ricezione, rossa in trasmissione (spenta senza CAT). */
function RxTxLamp({ tx, on, t }: { tx: boolean; on: boolean; t: (typeof STRINGS)["it"] }) {
  return (
    <span
      className={`rp-rxtx${on ? (tx ? " rp-rxtx-tx" : " rp-rxtx-rx") : ""}`}
      title={tx ? t.rpTxTitle : t.rpRxTitle}
      role="status"
      aria-label={tx ? t.rpTx : t.rpRx}
    >
      <span className="rp-rxtx-led" aria-hidden="true" />
      {tx ? t.rpTx : t.rpRx}
    </span>
  );
}

// ------------------------------------------------------------- pannello
const BRANDS: Record<RadioTheme, string> = { yaesu: "YAESU", icom: "ICOM", kenwood: "KENWOOD" };

/** Marca della radio e nominativo di chi usa l'app, sopra lo strumento. */
function RadioNameplate({ theme, model }: { theme: RadioTheme; model?: string }) {
  // modello della radio impostata nel CAT, senza la marca (2.0.0)
  const name = (findModel(model)?.name ?? "").replace(/^(Yaesu|Icom|Kenwood|Elecraft|Kenwood \/ Elecraft)\s*/i, "");
  return (
    <div className="rp-nameplate">
      <span className="rp-np-brand">{BRANDS[theme]}</span>
      {name && <span className="rp-np-modelname">{name}</span>}

    </div>
  );
}

/** Una delle tre radio memorizzate (CAT e schede audio). */
export type RadioSlot = { name: string; used: boolean };

/** Tre pulsanti per passare da una radio all'altra. */
function RadioSwitch({
  radios,
  active,
  onRadio,
  t,
}: {
  radios: RadioSlot[];
  active: number;
  onRadio: (index: number) => void;
  t: (typeof STRINGS)["it"];
}) {
  return (
    <div className="rp-radios" role="radiogroup" aria-label={t.rpRadios}>
      {radios.map((r, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={i === active}
          className={`rp-btn rp-radio-btn${i === active ? " rp-btn-on" : ""}${r.used ? "" : " rp-radio-new"}`}
          title={r.used ? `${t.rpRadio} ${i + 1}: ${r.name || "—"}` : t.rpRadioNew.replace("{N}", String(i + 1))}
          onClick={() => onRadio(i)}
        >
          <span className="rp-led" aria-hidden="true" />
          <span className="rp-btn-label">
            <b>{i + 1}</b> {r.name || (r.used ? "" : "+")}
          </span>
        </button>
      ))}
    </div>
  );
}

export function RadioPanel({
  language,
  cat: catSlow,
  onSetup,
  myCall = "",
  radios,
  activeRadio = 0,
  onRadio,
  rotor,
}: {
  language: Language;
  cat: CatState | null;
  onSetup: () => void;
  /** Mappa del rotore con il pulsante BEAM (2.0.0). */
  rotor?: { home: { lat: number; lon: number } | null; target: RotorTarget; config: RotorConfig };
  /** Nominativo di chi usa l'app (impostazioni del keyer). */
  myCall?: string;
  /** Le tre radio memorizzate e quella in uso (2.0.0). */
  radios?: RadioSlot[];
  activeRadio?: number;
  onRadio?: (index: number) => void;
}) {
  const t = STRINGS[language];
  // stato completo, aggiornato a ogni lettura dello strumento (10 volte al secondo)
  const catFast = useCatState(true);
  const cat = catFast ?? catSlow;
  // Lo stile segue la radio impostata nel CAT (Yaesu, Icom, Kenwood): non si
  // sceglie a mano (2.0.0).
  const theme: RadioTheme = cat?.protocol ?? "yaesu";
  const [collapsed, setCollapsed] = usePersistedState<boolean>("ui.radioCollapsed", false, isBool);
  const [stepIndex, setStepIndex] = usePersistedState<number>("ui.radioStep", 0, (v): v is number => typeof v === "number");
  const [bandMemory, setBandMemory] = usePersistedState<Record<string, number>>("ui.radioBands", {}, isBandMemory);
  const [error, setError] = useState("");
  // manopola su VFO A o VFO B (2.0.0); B serve in SPLIT per spostare la trasmissione
  const [knobVfo, setKnobVfo] = useState<"A" | "B">("A");
  const step = STEPS[Math.max(0, Math.min(STEPS.length - 1, stepIndex))];

  const connected = Boolean(cat?.connected && cat.mhz);
  const protocol = cat?.via === "rigctld" ? "rigctld" : cat?.protocol ?? "yaesu";
  const band = cat?.mhz ? bandOf(cat.mhz) : "";

  // ricorda l'ultima frequenza di ogni banda (per le radio senza band stack)
  useEffect(() => {
    if (!cat?.mhz || !band) return;
    const hz = Math.round(cat.mhz * 1e6);
    setBandMemory((m) => (m[band] === hz ? m : { ...m, [band]: hz }));
  }, [band, cat?.mhz, setBandMemory]);

  const send = useCallback(
    async (command: CatCommand) => {
      const run = catBridge()?.command;
      if (!run) return;
      const r = await run(command);
      setError(r.ok ? "" : `${t.rpCmdError}: ${r.error ?? ""}`);
    },
    [t],
  );

  // la manopola accumula i passi e li manda al massimo ogni 80 ms
  const pending = useRef(0);
  const knobRef = useRef<"A" | "B">("A");
  knobRef.current = knobVfo;
  const timer = useRef<number | null>(null);
  const onTune = useCallback(
    (steps: number) => {
      pending.current += steps;
      if (timer.current != null) return;
      timer.current = window.setTimeout(() => {
        timer.current = null;
        const n = pending.current;
        pending.current = 0;
        if (n) void send({ type: knobRef.current === "B" ? "tuneB" : "tune", deltaHz: n * step });
      }, 80);
    },
    [send, step],
  );
  useEffect(() => () => {
    if (timer.current != null) window.clearTimeout(timer.current);
  }, []);

  // SPLIT: in trasmissione il display mostra la frequenza di TX (VFO B), come la radio
  const split = Boolean(cat?.split);
  const showTxFreq = split && Boolean(cat?.tx) && Boolean(cat?.mhzB);
  const freq = showTxFreq && cat?.mhzB ? splitFreq(cat.mhzB) : cat?.mhz ? splitFreq(cat.mhz) : null;
  const freqB = cat?.mhzB ? splitFreq(cat.mhzB) : null;
  const freqA = cat?.mhz ? splitFreq(cat.mhz) : null;
  const isCw = cat?.mode?.startsWith("CW") ?? false;
  const watts = cat?.powerUnit === "W";
  const powerMax = watts ? cat?.maxPower ?? 200 : 100;
  // radio QRP (IC-705, KX3...): passi da 1 W
  const powerStep = watts && powerMax <= 20 ? 1 : 5;
  const powerMin = watts ? (powerMax <= 20 ? 1 : 5) : 0;

  if (collapsed) {
    return (
      <div className="radio-panel radio-panel-collapsed" data-radio={theme}>
        <span className="rp-brand">{theme === "yaesu" ? "YAESU" : theme === "icom" ? "ICOM" : "KENWOOD"}</span>
        <RxTxLamp tx={connected && Boolean(cat?.tx)} on={connected} t={t} />
        {freq ? (
          <span className="rp-mini-freq">
            {freq.m}.{freq.k}.<small>{freq.h}</small> <em>{cat?.mode}</em>
          </span>
        ) : (
          <span className="rp-mini-freq rp-dim">{t.rpNoCat}</span>
        )}
        <div className="bar-spacer" />
        {radios && onRadio && <RadioSwitch radios={radios} active={activeRadio} onRadio={onRadio} t={t} />}
        <button type="button" className="rp-btn rp-btn-mini" onClick={() => setCollapsed(false)} title={t.rpExpand}>
          ▾
        </button>
      </div>
    );
  }

  return (
    <div className="radio-panel" data-radio={theme}>
      <div className="rp-face">
        <div className="rp-meter-col">
        <RadioNameplate theme={theme} model={cat?.model} />
        <AnalogMeter
          db={connected ? cat?.sDb ?? null : null}
          tx={connected && Boolean(cat?.tx)}
          po={cat?.po ?? null}
          // scala dello stile scelto: FTDX101MP, TS-890 o IC-7300
          scale={theme === "yaesu" ? "ftdx101" : theme === "kenwood" ? "ts890" : "generic"}
        />
        </div>

        <div className="rp-display">
          {/* nominativo al centro sopra il display, con la stessa scritta della marca (2.0.0) */}
          {myCall.trim() && <div className="rp-np-brand rp-display-call">{myCall.trim().toUpperCase()}</div>}
          <div className="rp-lcd">
            <div className="rp-lcd-top">
              <RxTxLamp tx={connected && Boolean(cat?.tx)} on={connected} t={t} />
              <span className="rp-chip">VFO {showTxFreq ? "B" : cat?.vfo ?? "A"}</span>
              {split && <span className="rp-chip rp-chip-split">{t.rpSplit}</span>}
              {band && <span className="rp-chip">{band}</span>}
              {cat?.mode && <span className="rp-chip rp-chip-hot">{cat.mode}</span>}
              {cat?.narrow != null && <span className="rp-chip">{cat.narrow ? t.rpNarrow : t.rpWide}</span>}
              {cat?.filter != null && <span className="rp-chip">FIL{cat.filter}</span>}
              {cat?.widthHz != null && isCw && <span className="rp-chip">{cat.widthHz} Hz</span>}
            </div>
            {connected && freqA ? (
              // 2.0.0: VFO A grande a sinistra, VFO B più piccolo e di altro colore a destra
              <div className="rp-freqs">
                <div
                  className={`rp-freq rp-freq-a${split && !cat?.tx ? " rp-freq-rx" : ""}${knobVfo === "A" ? " rp-freq-knob" : ""}`}
                  aria-label={`VFO A ${freqA.m}.${freqA.k}.${freqA.h} MHz`}
                >
                  <span className="rp-freq-vfo">A</span>
                  <span className="rp-freq-m">{freqA.m}</span>
                  <span className="rp-freq-dot">.</span>
                  <span className="rp-freq-k">{freqA.k}</span>
                  <span className="rp-freq-dot">.</span>
                  <span className="rp-freq-h">{freqA.h}</span>
                </div>
                <div
                  className={`rp-freq rp-freq-b${split ? " rp-freq-b-split" : ""}${showTxFreq ? " rp-freq-b-tx" : ""}${knobVfo === "B" ? " rp-freq-knob" : ""}`}
                  aria-label={freqB ? `VFO B ${freqB.m}.${freqB.k}.${freqB.h} MHz` : "VFO B"}
                >
                  <span className="rp-freq-vfo">{split ? `B ${t.rpTxFreq}` : "B"}</span>
                  {freqB ? (
                    <>
                      <span className="rp-freq-m">{freqB.m}</span>
                      <span className="rp-freq-dot">.</span>
                      <span className="rp-freq-k">{freqB.k}</span>
                      <span className="rp-freq-dot">.</span>
                      <span className="rp-freq-h">{freqB.h}</span>
                    </>
                  ) : (
                    <span className="rp-freq-k">—</span>
                  )}
                  {split && freqB && cat?.mhz && cat?.mhzB ? (
                    <em className="rp-freq-off">
                      {cat.mhzB >= cat.mhz ? "+" : "−"}
                      {(Math.abs(cat.mhzB - cat.mhz) * 1000).toFixed(1)} kHz
                    </em>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="rp-freq rp-freq-none">
                <span>{t.rpNoCat}</span>
                <button type="button" className="rp-btn rp-btn-mini" onClick={onSetup}>
                  {t.rpSetupCat}
                </button>
              </div>
            )}
            <div className="rp-lcd-bottom">
              <span className="rp-sub">
                <b>{t.rpPower}</b> {cat?.power != null ? `${cat.power}${watts ? " W" : "%"}` : "—"}
              </span>
              <span className="rp-sub">
                <b>{t.rpAnt}</b> {cat?.antenna ?? "—"}
              </span>
            </div>
          </div>
          {error && <div className="rp-error">{error}</div>}
        </div>

        <div className="rp-knob-col">
          <TuningKnob
            onTune={onTune}
            step={step}
            onStep={() => setStepIndex((i) => (i + 1) % STEPS.length)}
            title={t.rpKnobTitle}
            stepLabel={t.rpStep}
            disabled={!connected}
          />
          {/* manopola su A o B: B sposta la trasmissione in SPLIT */}
          <div className="rp-knob-vfo" role="radiogroup" aria-label={t.rpKnobVfo} title={t.rpKnobVfo}>
            {(["A", "B"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={knobVfo === v}
                className={`rp-btn rp-btn-mini${knobVfo === v ? " rp-btn-on" : ""}${v === "B" && split ? " rp-knob-b-split" : ""}`}
                disabled={!connected || (v === "B" && !cat?.mhzB)}
                onClick={() => setKnobVfo(v)}
              >
                {v === "B" && split ? "B TX" : v}
              </button>
            ))}
          </div>
        </div>

        <div className="rp-keys">
          <div className="rp-row" role="group" aria-label={t.rpBand}>
            {BANDS.map((b) => (
              <Btn
                key={b}
                on={band === b}
                disabled={!connected}
                onClick={() =>
                  void send(protocol === "yaesu" ? { type: "band", band: b } : { type: "band", band: b, hz: bandMemory[b] })
                }
              >
                {b.replace("M", "")}
              </Btn>
            ))}
          </div>
          <div className="rp-row">
            {MODES.map((m) => (
              <Btn key={m} on={cat?.mode === m || (m === "CW" && cat?.mode === "CW-U") || (m === "CW-R" && cat?.mode === "CW-L")} disabled={!connected} onClick={() => void send({ type: "mode", mode: m })}>
                {m}
              </Btn>
            ))}
            <span className="rp-sep" />
            <Btn disabled={!connected} onClick={() => void send({ type: "swap" })} title={t.rpVfoSwapTitle}>
              {t.rpVfoSwap}
            </Btn>
            <Btn disabled={!connected} onClick={() => void send({ type: "aeqb" })} title={t.rpVfoCopyTitle}>
              {t.rpVfoCopy}
            </Btn>
            <span className="rp-sep" />
            <Btn on={split} disabled={!connected} onClick={() => void send({ type: "split", on: !split })} title={t.rpSplitTitle}>
              {t.rpSplit}
            </Btn>
            {[1, 2, 5].map((n) => (
              <Btn
                key={n}
                disabled={!connected}
                onClick={() => void send({ type: "splitUp", deltaHz: n * 1000 })}
                title={t.rpUpTitle.replace(/\{N\}/g, String(n))}
              >
                UP {n}
              </Btn>
            ))}
          </div>
          <div className="rp-row">
            <span className="rp-cap">{t.rpFilter}</span>
            {protocol === "yaesu" ? (
              <>
                <Btn on={cat?.narrow === true} disabled={!connected} onClick={() => void send({ type: "filter", value: "narrow" })}>
                  {t.rpNarrow}
                </Btn>
                <Btn on={cat?.narrow === false} disabled={!connected} onClick={() => void send({ type: "filter", value: "wide" })}>
                  {t.rpWide}
                </Btn>
              </>
            ) : protocol === "icom" ? (
              [1, 2, 3].map((f) => (
                <Btn key={f} on={cat?.filter === f} disabled={!connected} onClick={() => void send({ type: "filter", value: f })}>
                  FIL{f}
                </Btn>
              ))
            ) : (
              CW_WIDTHS.map((w) => (
                <Btn key={w} on={cat?.widthHz === w} disabled={!connected} onClick={() => void send({ type: "filter", value: w })}>
                  {w}
                </Btn>
              ))
            )}
            <span className="rp-sep" />
            <span className="rp-cap" title={t.rpPowerTitle}>{t.rpPower}</span>
            <Btn
              disabled={!connected || cat?.power == null}
              title={t.rpPowerTitle}
              onClick={() => void send({ type: "power", value: Math.max(powerMin, (cat?.power ?? 0) - powerStep) })}
            >
              −
            </Btn>
            <Btn
              disabled={!connected || cat?.power == null}
              title={t.rpPowerTitle}
              onClick={() => void send({ type: "power", value: Math.min(powerMax, (cat?.power ?? 0) + powerStep) })}
            >
              +
            </Btn>
            <span className="rp-sep" />
            <span className="rp-cap">{t.rpAnt}</span>
            {[1, 2, 3].map((a) => (
              <Btn key={a} on={cat?.antenna === a} disabled={!connected} onClick={() => void send({ type: "antenna", value: a })}>
                {a}
              </Btn>
            ))}
          </div>
        </div>

        {rotor && <RotorMap language={language} home={rotor.home} target={rotor.target} rotor={rotor.config} />}
        <div className="rp-side">
          {radios && onRadio && <RadioSwitch radios={radios} active={activeRadio} onRadio={onRadio} t={t} />}
          <button type="button" className="rp-btn rp-btn-mini" onClick={() => setCollapsed(true)} title={t.rpCollapse}>
            ▴
          </button>
        </div>
      </div>
    </div>
  );
}
