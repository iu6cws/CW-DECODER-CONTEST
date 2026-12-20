// Impostazioni di stazione e contest, registro dei doppi, collegamenti con
// rotore e aggiornamenti (IU6CWS 1.7.0).
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePersistedState } from "./usePersistedState";
import { loadCty, loadScp, onDxDataChange } from "../utils/dx";

const isString = (v: unknown): v is string => typeof v === "string";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isNumberIn = (lo: number, hi: number) => (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
export type Sideband = "auto" | "usb" | "lsb";
const isSideband = (v: unknown): v is Sideband => v === "auto" || v === "usb" || v === "lsb";

export function useStationSettings() {
  const [locator, setLocator] = usePersistedState("station.locator", "JN72IB", isString);
  const [rotorOn, setRotorOn] = usePersistedState("station.rotorOn", true, isBool);
  const [rotorHost, setRotorHost] = usePersistedState("station.rotorHost", "127.0.0.1", isString);
  const [rotorPort, setRotorPort] = usePersistedState("station.rotorPort", 4533, isNumberIn(1, 65535));
  const [cwPitch, setCwPitch] = usePersistedState("station.cwPitch", 600, isNumberIn(300, 1000));
  const [sideband, setSideband] = usePersistedState<Sideband>("station.sideband", "auto", isSideband);
  const [autoFill, setAutoFill] = usePersistedState("contest.autoFill", true, isBool);
  const [esm, setEsm] = usePersistedState("contest.esm", false, isBool);
  const [autoCqSeconds, setAutoCqSeconds] = usePersistedState("contest.autoCqSeconds", 5, isNumberIn(1, 30));
  const [followWpm, setFollowWpm] = usePersistedState("keyer.followWpm", false, isBool);
  const [showConfidence, setShowConfidence] = usePersistedState("decoder.showConfidence", true, isBool);
  const [scpOn, setScpOn] = usePersistedState("contest.scp", true, isBool);
  const [autoCorrect, setAutoCorrect] = usePersistedState("decoder.autoCorrect", true, isBool);
  const [lineBreaks, setLineBreaks] = usePersistedState("decoder.lineBreaks", true, isBool);
  const [updateCheck, setUpdateCheck] = usePersistedState("app.updateCheck", true, isBool);
  return {
    locator, setLocator, rotorOn, setRotorOn, rotorHost, setRotorHost, rotorPort, setRotorPort,
    cwPitch, setCwPitch, sideband, setSideband, autoFill, setAutoFill, esm, setEsm,
    autoCqSeconds, setAutoCqSeconds, followWpm, setFollowWpm, showConfidence, setShowConfidence,
    scpOn, setScpOn, updateCheck, setUpdateCheck,
    autoCorrect, setAutoCorrect, lineBreaks, setLineBreaks,
  };
}
export type StationSettings = ReturnType<typeof useStationSettings>;

/** Ridisegna quando paesi o SCP sono pronti; li carica alla prima chiamata. */
export function useDxData() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    void loadCty();
    void loadScp();
    return onDxDataChange(() => setTick((t) => t + 1));
  }, []);
  return tick;
}

// --------------------------------------------------- doppi (gara in corso)
const WORKED_KEY = "contest.worked.v1";
type Worked = Record<string, string[]>; // banda → nominativi
let worked: Worked = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(WORKED_KEY) ?? "{}") as unknown;
    return raw && typeof raw === "object" ? (raw as Worked) : {};
  } catch {
    return {};
  }
})();
const workedListeners = new Set<() => void>();
function saveWorked(next: Worked) {
  worked = next;
  try {
    localStorage.setItem(WORKED_KEY, JSON.stringify(worked));
  } catch {
    /* non indispensabile */
  }
  workedListeners.forEach((l) => l());
}
const bandKey = (band: string) => (band || "?").toUpperCase();

export const workedStore = {
  isDupe: (call: string, band: string) => (worked[bandKey(band)] ?? []).includes(call.toUpperCase()),
  add: (call: string, band: string) => {
    const k = bandKey(band);
    const list = worked[k] ?? [];
    if (!list.includes(call.toUpperCase())) saveWorked({ ...worked, [k]: [...list, call.toUpperCase()] });
  },
  reset: () => saveWorked({}),
  count: () => Object.values(worked).reduce((n, l) => n + l.length, 0),
};

export function useWorked() {
  return useSyncExternalStore(
    (l) => {
      workedListeners.add(l);
      return () => workedListeners.delete(l);
    },
    () => worked,
  );
}

// --------------------------------------------------------------- rotore
export const rotorBridge = () => (typeof window !== "undefined" ? window.deepcw?.rotor : undefined);
export const dxBridge = () => (typeof window !== "undefined" ? window.deepcw?.dx : undefined);
export const updateBridge = () => (typeof window !== "undefined" ? window.deepcw?.update : undefined);

/** Aggiornamento disponibile su GitHub (null se nessuno o controllo spento). */
export type UpdateInfo = { version: string; url: string; current: string; notes: string };

/**
 * Controlla le nuove versioni 8 s dopo l'avvio e poi ogni 6 ore (2.0.0).
 * Alla prima volta che trova una versione manda anche una notifica di sistema.
 */
export function useUpdateCheck(enabled: boolean) {
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    const u = updateBridge();
    if (!enabled || !u) {
      setUpdate(null);
      return;
    }
    let cancelled = false;
    const check = () =>
      void u.check().then((r) => {
        if (cancelled || !r?.available) return;
        const info = { version: r.version, url: r.url, current: r.current, notes: r.notes ?? "" };
        setUpdate(info);
        notifyOnce(info);
      });
    const first = window.setTimeout(check, 8000);
    const every = window.setInterval(check, 6 * 3600_000);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [enabled]);
  return update;
}

/** Notifica di sistema (Centro notifiche del Mac), una sola volta per versione. */
function notifyOnce(info: UpdateInfo) {
  try {
    const key = "update.notified";
    if (localStorage.getItem(key) === info.version) return;
    localStorage.setItem(key, info.version);
    if (typeof Notification === "undefined") return;
    const it = (navigator.language || "it").startsWith("it");
    const n = new Notification(`CW DECODER CONTEST ${info.version}`, {
      body: it
        ? "È disponibile una nuova versione. Clic per aprire la pagina di download."
        : "A new version is available. Click to open the download page.",
    });
    n.onclick = () => window.open(info.url, "_blank");
  } catch {
    // notifiche non disponibili: resta l'avviso nella finestra
  }
}
