// CAT della radio (IU6CWS 1.9.0): stato, impostazioni e frequenza "migliore"
// fra CAT e programma di log.
import { useCallback, useEffect, useState } from "react";
import type { CatConfig, CatState, MldxRadio } from "../i18n";
import { useMldxRadio } from "./useKeyer";

export const catBridge = () => (typeof window !== "undefined" ? window.deepcw?.cat : undefined);

// Campi che cambiano 10 volte al secondo (strumento): chi non li mostra non
// deve ridisegnarsi a ogni lettura (2.0.0).
const FAST_FIELDS = new Set(["sDb", "sRaw", "po", "poRaw", "at"]);
function sameExceptFast(a: CatState | null, b: CatState | null) {
  if (!a || !b) return a === b;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (FAST_FIELDS.has(key)) continue;
    if ((a as Record<string, unknown>)[key] !== (b as Record<string, unknown>)[key]) return false;
  }
  return true;
}

/**
 * Stato del CAT. Con fast = false (la pagina principale) si aggiorna solo
 * quando cambia qualcosa oltre allo strumento; il pannello radio usa fast = true.
 */
export function useCatState(fast = true) {
  const [state, setState] = useState<CatState | null>(null);
  useEffect(() => {
    const c = catBridge();
    if (!c) return;
    const set = (next: CatState | null) =>
      setState((prev) => (fast || !sameExceptFast(prev, next) ? next : prev));
    void c.state().then(set);
    return c.onState(set);
  }, [fast]);
  return state;
}

export function useCatConfig() {
  const [config, setConfigState] = useState<CatConfig | null>(null);
  useEffect(() => {
    void catBridge()?.getConfig().then(setConfigState);
  }, []);
  const setConfig = useCallback(async (patch: Partial<CatConfig>) => {
    const next = await catBridge()?.setConfig(patch);
    if (next) setConfigState(next);
    return next;
  }, []);
  return { config, setConfig };
}

/** Banda radioamatoriale dalla frequenza (MHz). */
export function bandOf(mhz: number): string {
  const bands: [number, number, string][] = [
    [1.8, 2.0, "160M"], [3.5, 4.0, "80M"], [5.25, 5.45, "60M"], [7.0, 7.3, "40M"], [10.1, 10.15, "30M"],
    [14.0, 14.35, "20M"], [18.068, 18.168, "17M"], [21.0, 21.45, "15M"], [24.89, 24.99, "12M"],
    [28.0, 29.7, "10M"], [50.0, 54.0, "6M"], [70.0, 70.5, "4M"], [144.0, 148.0, "2M"], [430.0, 440.0, "70CM"],
  ];
  return bands.find(([lo, hi]) => mhz >= lo && mhz <= hi)?.[2] ?? "";
}

export type RigInfo = MldxRadio & {
  /** S-meter dal CAT (dB rispetto a S9), null senza CAT. */
  sDb: number | null;
  viaCat: boolean;
};

/**
 * Frequenza, modo e S-meter della radio: dal CAT se collegato, altrimenti dal
 * programma di log (MacLoggerDX / Log4OM...).
 */
export function useRigInfo(): { rig: RigInfo | null; cat: CatState | null } {
  // la pagina principale non si ridisegna a ogni lettura dello S-meter
  const cat = useCatState(false);
  const log = useMldxRadio();
  if (cat?.connected && cat.mhz) {
    return {
      cat,
      rig: {
        mhz: cat.mhz,
        mode: cat.mode,
        band: bandOf(cat.mhz),
        source: "udp",
        app: "CAT",
        at: cat.at,
        sDb: cat.sDb,
        viaCat: true,
      },
    };
  }
  return { cat, rig: log ? { ...log, sDb: null, viaCat: false } : null };
}

/** dB rispetto a S9 → "S7", "S9", "S9+20". */
export function sLabel(db: number): string {
  if (db < 0) return `S${Math.max(0, Math.round(9 + db / 6))}`;
  const over = Math.round(db / 10) * 10;
  return over > 0 ? `S9+${over}` : "S9";
}
