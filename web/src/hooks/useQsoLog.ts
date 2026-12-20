// Log dei QSO normali (IU6CWS 2.0.1): quelli registrati con "Log QSO" fuori
// dal contest, mostrati nella finestra Log / DX cluster accanto al testo.
// Il QSO va comunque al programma di log e al file ADIF come prima: questo
// elenco serve solo per vederli, cercarli e sapere se una stazione è già
// stata collegata.
import { useCallback } from "react";
import { usePersistedState } from "./usePersistedState";
import type { ContestQso } from "../contests";

/** QSO normale: come quello del contest, più la nota. */
export type QsoEntry = ContestQso & { note?: string };

export type QsoLogState = {
  log: QsoEntry[];
  add: (qso: QsoEntry) => void;
  update: (index: number, patch: Partial<QsoEntry>) => void;
  remove: (index: number) => void;
  reset: () => void;
};

const MAX_QSOS = 5000;
const isLog = (v: unknown): v is QsoEntry[] => Array.isArray(v);

export function useQsoLog(): QsoLogState {
  const [log, setLog] = usePersistedState<QsoEntry[]>("qso.log", [], isLog);
  const add = useCallback((qso: QsoEntry) => setLog((l) => [...l, qso].slice(-MAX_QSOS)), [setLog]);
  const update = useCallback(
    (index: number, patch: Partial<QsoEntry>) => setLog((l) => l.map((q, i) => (i === index ? { ...q, ...patch } : q))),
    [setLog],
  );
  const remove = useCallback((index: number) => setLog((l) => l.filter((_, i) => i !== index)), [setLog]);
  const reset = useCallback(() => setLog([]), [setLog]);
  return { log, add, update, remove, reset };
}
