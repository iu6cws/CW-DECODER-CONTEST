// Stato del contest in corso (IU6CWS 2.0.0): contest scelto, miei dati per lo
// scambio, log del contest (doppi, ritmo, Cabrillo).
import { useCallback, useMemo } from "react";
import { usePersistedState } from "./usePersistedState";
import type { Macro } from "./useKeyer";
import {
  CONTESTS,
  DEFAULT_MY_EXCHANGE,
  DEFAULT_CABRILLO,
  type CabrilloInfo,
  findContest,
  type ContestDef,
  type ContestQso,
  type MyExchange,
} from "../contests";

const isId = (v: unknown): v is string => v === "" || CONTESTS.some((c) => c.id === v);
const isMy = (v: unknown): v is MyExchange =>
  Boolean(v) && typeof v === "object" && Object.values(v as object).every((x) => typeof x === "string");
const isLog = (v: unknown): v is ContestQso[] => Array.isArray(v);
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isMacros = (v: unknown): v is Macro[] | null =>
  v === null || (Array.isArray(v) && v.every((m) => m && typeof m.label === "string" && typeof m.text === "string"));

export type ContestState = {
  def: ContestDef | null;
  contestId: string;
  setContestId: (id: string) => void;
  my: MyExchange;
  setMy: (patch: Partial<MyExchange>) => void;
  cut: boolean;
  setCut: (on: boolean) => void;
  /** Riscrive il file ADIF del contest a ogni QSO. */
  autoAdif: boolean;
  setAutoAdif: (on: boolean) => void;
  /** AutoSend in RUN: 0 = spento, -1 = alla prima lettera dopo il numero, N = dopo N caratteri. */
  autoSend: number;
  setAutoSend: (v: number) => void;
  /** Intestazione del Cabrillo (nome, indirizzo, categorie, soapbox). */
  cabrillo: CabrilloInfo;
  setCabrillo: (patch: Partial<CabrilloInfo>) => void;
  /** Messaggi F1-F6 del contest cambiati dall'utente (null = di serie). */
  runMacros: Macro[] | null;
  spMacros: Macro[] | null;
  setContestMacros: (sp: boolean, macros: Macro[] | null) => void;
  /** S&P (cerca e rispondi) invece di RUN. */
  sp: boolean;
  setSp: (on: boolean) => void;
  log: ContestQso[];
  add: (qso: ContestQso) => void;
  /** Corregge un QSO (indice nel log, dal primo). */
  update: (index: number, patch: Partial<ContestQso>) => void;
  remove: (index: number) => void;
  /** Stesso nominativo già collegato su questa banda. */
  isDupe: (call: string, band: string) => boolean;
  /** Azzera log e doppi (il numero progressivo si azzera a parte). */
  reset: () => void;
  stats: { qsos: number; rate10: number; rate60: number };
};

export function useContest(): ContestState {
  const [contestId, setContestId] = usePersistedState<string>("contest.id", "", isId);
  const [myStored, setMyStored] = usePersistedState<MyExchange>("contest.my", DEFAULT_MY_EXCHANGE, isMy);
  const [cut, setCut] = usePersistedState<boolean>("contest.cut", true, isBool);
  const [autoSend, setAutoSend] = usePersistedState<number>("contest.autoSend", 0, (v): v is number => typeof v === "number");
  const [cabStored, setCabStored] = usePersistedState<CabrilloInfo>("contest.cabrillo", DEFAULT_CABRILLO, isMy as unknown as (v: unknown) => v is CabrilloInfo);
  const cabrillo = useMemo(() => ({ ...DEFAULT_CABRILLO, ...cabStored }), [cabStored]);
  const setCabrillo = useCallback(
    (patch: Partial<CabrilloInfo>) => setCabStored((x) => ({ ...DEFAULT_CABRILLO, ...x, ...patch })),
    [setCabStored],
  );
  const [runMacros, setRunMacros] = usePersistedState<Macro[] | null>("contest.macrosRun", null, isMacros);
  const [spMacros, setSpMacros] = usePersistedState<Macro[] | null>("contest.macrosSp", null, isMacros);
  const setContestMacros = useCallback(
    (spMode: boolean, m: Macro[] | null) => (spMode ? setSpMacros(m) : setRunMacros(m)),
    [setRunMacros, setSpMacros],
  );
  const [sp, setSp] = usePersistedState<boolean>("contest.sp", false, isBool);
  const [autoAdif, setAutoAdif] = usePersistedState<boolean>("contest.autoAdif", true, isBool);
  const [log, setLog] = usePersistedState<ContestQso[]>("contest.log", [], isLog);
  const my = useMemo(() => ({ ...DEFAULT_MY_EXCHANGE, ...myStored }), [myStored]);
  const def = findContest(contestId);

  const setMy = useCallback(
    (patch: Partial<MyExchange>) => setMyStored((m) => ({ ...DEFAULT_MY_EXCHANGE, ...m, ...patch })),
    [setMyStored],
  );
  const add = useCallback((qso: ContestQso) => setLog((l) => [...l, qso]), [setLog]);
  const reset = useCallback(() => setLog([]), [setLog]);
  const update = useCallback(
    (index: number, patch: Partial<ContestQso>) => setLog((l) => l.map((q, i) => (i === index ? { ...q, ...patch } : q))),
    [setLog],
  );
  const remove = useCallback((index: number) => setLog((l) => l.filter((_, i) => i !== index)), [setLog]);

  const dupes = useMemo(() => new Set(log.map((q) => `${q.call}|${q.band.toUpperCase()}`)), [log]);
  const isDupe = useCallback(
    (call: string, band: string) => Boolean(call) && dupes.has(`${call.toUpperCase()}|${band.toUpperCase()}`),
    [dupes],
  );

  const stats = useMemo(() => {
    const now = Date.now();
    const within = (min: number) => log.filter((q) => now - Date.parse(q.at) < min * 60000).length;
    return { qsos: log.length, rate10: within(10) * 6, rate60: within(60) };
  }, [log]);

  return { def, contestId, setContestId, my, setMy, cut, setCut, autoAdif, setAutoAdif, cabrillo, setCabrillo, runMacros, spMacros, setContestMacros, sp, setSp, autoSend, setAutoSend, log, add, update, remove, isDupe, reset, stats };
}
