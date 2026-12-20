// Stato e impostazioni del keyer CW (IU6CWS), condivisi dai componenti.
import { useCallback, useEffect, useState } from "react";
import { usePersistedState } from "./usePersistedState";
import type { KeyerStatus, LoggerConfig, MldxRadio } from "../i18n";

export const bridge = () => (typeof window !== "undefined" ? window.deepcw?.keyer : undefined);
export const isKeyerAvailable = () => bridge() !== undefined;

export type Macro = { label: string; text: string };

const DEFAULT_MACROS: Macro[] = [
  { label: "CQ", text: "CQ CQ DE {MYCALL} {MYCALL} K" },
  {
    label: "RST",
    text: "{CALL} DE {MYCALL} TNX FER CALL UR RST {RST} {RST} <BT> NAME DAMIAN <BT> QTH CUPELLO <BT> HW? {CALL} DE {MYCALL} <KN>",
  },
  { label: "5NN", text: "{CALL} 5NN {NR}" },
  { label: "TU", text: "TU {MYCALL}" },
  { label: "73", text: "{CALL} DE {MYCALL} TNX QSO 73 <SK> EE" },
  { label: "AGN", text: "AGN?" },
];

const isMacros = (v: unknown): v is Macro[] =>
  Array.isArray(v) &&
  v.length === DEFAULT_MACROS.length &&
  v.every((m) => m && typeof m.label === "string" && typeof m.text === "string");
const isString = (v: unknown): v is string => typeof v === "string";
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isLine = (v: unknown): v is "dtr" | "rts" => v === "dtr" || v === "rts";

export function useKeyerSettings() {
  const [macros, setMacros] = usePersistedState<Macro[]>("keyer.macros", DEFAULT_MACROS, isMacros);
  const [myCall, setMyCall] = usePersistedState<string>("keyer.myCall", "IU6CWS", isString);
  const [rst, setRst] = usePersistedState<string>("keyer.rst", "5NN", isString);
  const [nr, setNr] = usePersistedState<number>("keyer.nr", 1, isNumber);
  const [wpm, setWpm] = usePersistedState<number>("keyer.wpm", 25, isNumber);
  const [portPath, setPortPath] = usePersistedState<string>("keyer.port", "", isString);
  const [line, setLine] = usePersistedState<"dtr" | "rts">("keyer.line", "dtr", isLine);
  return { macros, setMacros, myCall, setMyCall, rst, setRst, nr, setNr, wpm, setWpm, portPath, setPortPath, line, setLine };
}
export type KeyerSettings = ReturnType<typeof useKeyerSettings>;

export function useKeyerStatus() {
  const [status, setStatus] = useState<KeyerStatus | null>(null);
  useEffect(() => {
    const k = bridge();
    if (!k) return;
    void k.status().then(setStatus);
    return k.onStatus(setStatus);
  }, []);
  return status;
}

/** Sostituisce i segnaposto nel testo di un messaggio. */
export function expandMacro(text: string, values: { myCall: string; call: string; rst: string; nr: number }) {
  return text
    .replace(/\{MYCALL\}/gi, values.myCall)
    .replace(/\{CALL\}/gi, values.call)
    .replace(/\{RST\}/gi, values.rst)
    .replace(/\{NR\}/gi, String(values.nr).padStart(3, "0"))
    .replace(/\s+/g, " ")
    .trim();
}


// ------------------------------------------------------------ MacLoggerDX
export const mldxBridge = () =>
  typeof window !== "undefined" ? window.deepcw?.mldx : undefined;

/** Collegamento con il programma di log acceso o spento (2.0.0). null = non disponibile. */
export function useLoggerEnabled(): [boolean | null, (on: boolean) => void] {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    const m = mldxBridge();
    if (!m?.getEnabled) return;
    void m.getEnabled().then((v) => setOn(v ?? null));
    return m.on("mldx:enabled", ((v: boolean) => setOn(v)) as (p: never) => void);
  }, []);
  const set = useCallback((next: boolean) => {
    const m = mldxBridge();
    if (!m?.setEnabled) return;
    setOn(next);
    void m.setEnabled(next).then((v) => setOn(v ?? next));
  }, []);
  return [on, set];
}

/** Frequenza, banda e modo letti da MacLoggerDX (null se non disponibili). */
export function useMldxRadio() {
  const [radio, setRadio] = useState<MldxRadio | null>(null);
  useEffect(() => {
    const m = mldxBridge();
    if (!m) return;
    void m.radio().then(setRadio);
    const off = m.on("mldx:radio", ((r: MldxRadio | null) => setRadio(r)) as (p: never) => void);
    // senza aggiornamenti per 20 s la frequenza non è più affidabile
    const id = window.setInterval(() => {
      setRadio((r) => (r && Date.now() - r.at > 20000 ? null : r));
    }, 5000);
    return () => {
      off();
      window.clearInterval(id);
    };
  }, []);
  return radio;
}

/** 7.02500 MHz → "7.025.00" come sul display della radio. */
export function formatMhz(mhz: number) {
  const khz = Math.round(mhz * 100000) / 100; // kHz con 2 decimali
  const [intPart, dec] = khz.toFixed(2).split(".");
  const mhzPart = intPart.slice(0, -3) || "0";
  return `${mhzPart}.${intPart.slice(-3).padStart(3, "0")}.${dec}`;
}

export const CALLSIGN_RE =
  /^(?:[A-Z0-9]{1,4}\/)?(?:[A-Z]{1,2}|[0-9][A-Z]|[A-Z][0-9])[0-9][A-Z]{1,4}(?:\/[A-Z0-9]{1,4})?$/;

// ------------------------------------------------ programma di log (Windows)
export const loggerBridge = () =>
  typeof window !== "undefined" ? window.deepcw?.logger : undefined;

/** Impostazioni del programma di log via UDP (solo Windows). */
export function useLoggerConfig() {
  const [config, setConfig] = useState<LoggerConfig | null>(null);
  useEffect(() => {
    const l = loggerBridge();
    if (!l) return;
    void l.getConfig().then(setConfig);
    return l.onConfig(setConfig);
  }, []);
  return config;
}

/** Nome del programma di log da mostrare nei messaggi. */
export function useLoggerName() {
  const config = useLoggerConfig();
  if (!loggerBridge()) return "MacLoggerDX";
  return config?.name ?? "Log";
}

export const withLog = (text: string, name: string) => text.replace(/\{LOG\}/g, name);
