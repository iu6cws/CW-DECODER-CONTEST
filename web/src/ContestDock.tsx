// Finestra del contest (IU6CWS 2.0.0), accanto al testo decodificato, sul
// modello di SkookumLogger: controllo del nominativo (doppio, paese, bande già
// fatte, nuovi moltiplicatori, nominativi simili), riepilogo per banda, log
// visibile e correggibile, attività in banda dal DX cluster.
// 2.0.1: la stessa finestra c'è anche in modalità QSO normale (senza contest):
// log dei QSO normali, già collegato per banda, nuovo paese, DX cluster.
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { usePersistedState } from "./hooks/usePersistedState";
import { STRINGS, type Language } from "./i18n";
import type { ContestState } from "./hooks/useContest";
import type { ClusterHook } from "./hooks/useCluster";
import type { QsoEntry, QsoLogState } from "./hooks/useQsoLog";
import { bandOfKhz, bandSummary, multSet, newMults, type ContestQso } from "./contests";
import { lookupDxcc, onDxDataChange, scpNearest, scpPartial } from "./utils/dx";

const DOCK_BANDS = ["160M", "80M", "40M", "20M", "15M", "10M"];
// segmenti CW (kHz) delle bande da contest
const CW_SEGMENTS: [number, number][] = [
  [1800, 1850], [3500, 3600], [7000, 7060], [10100, 10140], [14000, 14080],
  [18068, 18100], [21000, 21080], [24890, 24920], [28000, 28100], [50000, 50100],
];
const inCwSegment = (khz: number) => CW_SEGMENTS.some(([lo, hi]) => khz >= lo && khz <= hi);
const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{([A-Z0-9]+)\}/g, (_, k: string) => String(values[k] ?? ""));
/** Distanza di Damerau-Levenshtein al massimo 1 (una lettera sbagliata, in più, in meno o scambiata). */
function nearOne(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const d = [...a].map((ch, i) => (ch === b[i] ? -1 : i)).filter((i) => i >= 0);
    return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]);
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  for (let i = 0; i < l.length; i++) if (l.slice(0, i) + l.slice(i + 1) === s) return true;
  return false;
}
const isWidth = (v: unknown): v is number => typeof v === "number" && v >= 300 && v <= 1200;
const isSplit = (v: unknown): v is number => typeof v === "number" && v >= 0.15 && v <= 0.85;

/** Trascinamento con il puntatore: chiama move(dx, dy) dall'inizio. */
function dragWith(event: ReactPointerEvent<HTMLElement>, cursor: string, move: (dx: number, dy: number) => void) {
  event.preventDefault();
  const x0 = event.clientX;
  const y0 = event.clientY;
  const el = event.currentTarget;
  el.setPointerCapture(event.pointerId);
  document.body.classList.add("cd-dragging");
  document.body.style.cursor = cursor;
  const onMove = (e: PointerEvent) => move(e.clientX - x0, e.clientY - y0);
  const onUp = () => {
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onUp);
    document.body.classList.remove("cd-dragging");
    document.body.style.cursor = "";
  };
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
}
const hhmm = (iso: string) => `${iso.slice(11, 13)}${iso.slice(14, 16)}`;

type Props = {
  language: Language;
  contest: ContestState;
  cluster: ClusterHook;
  call: string;
  setCall: (call: string) => void;
  band: string;
  myCall: string;
  /** Log dei QSO normali: si usa quando non c'è un contest in corso (2.0.1). */
  qsoLog: QsoLogState;
  /** Chiude la finestra (solo in modalità QSO normale). */
  onClose?: () => void;
};

/** Log mostrato nella finestra: quello del contest o quello dei QSO normali. */
type LogStore = {
  log: QsoEntry[];
  update: (index: number, patch: Partial<QsoEntry>) => void;
  remove: (index: number) => void;
};

export function ContestDock({ language, contest: c, cluster, call, setCall, band, myCall, qsoLog, onClose }: Props) {
  const t = STRINGS[language];
  const def = c.def;
  const store: LogStore = def ? c : qsoLog;
  const log = store.log;
  // larghezza della finestra e divisione fra log e attività (si trascinano)
  const [width, setWidth] = usePersistedState<number>("contest.dockWidth", 430, isWidth);
  const [split, setSplit] = usePersistedState<number>("contest.dockSplit", 0.5, isSplit);
  const bodyRef = useRef<HTMLDivElement>(null);
  // ridisegna quando arrivano i dati dei paesi (cty) o dell'SCP
  const [dxRev, setDxRev] = useState(0);
  useEffect(() => onDxDataChange(() => setDxRev((n) => n + 1)), []);

  const taken = useMemo(() => (def ? multSet(def, c.log) : new Set<string>()), [def, c.log]);
  const workedBands = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const q of log) {
      const k = q.call.toUpperCase();
      if (!m.has(k)) m.set(k, new Set());
      m.get(k)!.add(q.band.toUpperCase());
    }
    return m;
  }, [log]);
  // QSO normali: paesi (DXCC) già collegati, per segnalare un paese nuovo
  const workedCountries = useMemo(() => {
    const s = new Set<string>();
    if (def) return s;
    for (const q of log) {
      const name = lookupDxcc(q.call)?.name;
      if (name) s.add(name);
    }
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, def, dxRev]);
  const newCountry = (spotCall: string) => {
    const name = lookupDxcc(spotCall)?.name;
    return Boolean(name) && !workedCountries.has(name!);
  };

  const B = band.toUpperCase();
  const cur = call.toUpperCase();
  const valid = /^[A-Z0-9/]{3,}$/.test(cur) && /\d/.test(cur);
  const dupe = valid && Boolean(workedBands.get(cur)?.has(B));
  const info = valid ? lookupDxcc(cur) : null;
  const nm = !valid || dupe ? [] : def ? newMults(def, taken, cur, B) : newCountry(cur) ? [info?.name ?? ""] : [];
  const title = def ? def.name : t.qdTitle;

  return (
    <aside className="contest-dock" aria-label={title} style={{ width }}>
      <div
        className="cd-resize-x"
        role="separator"
        aria-orientation="vertical"
        title={t.cdResizeWidth}
        onDoubleClick={() => setWidth(430)}
        onPointerDown={(e) => {
          const w0 = width;
          dragWith(e, "col-resize", (dx) => setWidth(Math.round(Math.min(1200, Math.max(300, Math.min(w0 - dx, window.innerWidth - 480))))));
        }}
      />
      <header className="cd-head">
        <b className="cd-name">{title}</b>
        {def && (
        <div className="cd-mode" role="group" aria-label="RUN / S&P">
          <button type="button" className={`cd-chip${!c.sp ? " cd-on" : ""}`} onClick={() => c.setSp(false)} title={t.cdRunHint}>
            RUN
          </button>
          <button type="button" className={`cd-chip${c.sp ? " cd-on" : ""}`} onClick={() => c.setSp(true)} title={t.cdSpHint}>
            S&amp;P
          </button>
        </div>
        )}
        {def ? (
          <span className="cd-rate" title={t.cdRateHint}>
            {c.stats.qsos} QSO · {c.stats.rate10}/h · {c.stats.rate60}/60′
          </span>
        ) : (
          <span className="cd-rate">{log.length} QSO</span>
        )}
        {onClose && (
          <button type="button" className="cd-chip cd-close" onClick={onClose} title={t.qdHide} aria-label={t.qdHide}>
            ✕
          </button>
        )}
      </header>

      <CheckPane
        t={t}
        call={cur}
        valid={valid}
        dupe={dupe}
        newMults={nm}
        info={info}
        bands={workedBands.get(cur)}
        band={B}
        log={log}
        setCall={setCall}
        normal={!def}
      />

      {def && <Summary t={t} language={language} c={c} />}

      <div className="cd-split" ref={bodyRef}>
        <div className="cd-split-a" style={{ flexGrow: split }}>
          <LogPane t={t} c={store} setCall={setCall} normal={!def} />
        </div>
        <div
          className="cd-resize-y"
          role="separator"
          aria-orientation="horizontal"
          title={t.cdResizeSplit}
          onDoubleClick={() => setSplit(0.5)}
          onPointerDown={(e) => {
            const s0 = split;
            const h = bodyRef.current?.getBoundingClientRect().height || 1;
            dragWith(e, "row-resize", (_dx, dy) => setSplit(Math.min(0.85, Math.max(0.15, s0 + dy / h))));
          }}
        />
        <div className="cd-split-b" style={{ flexGrow: 1 - split }}>
      <ActivityPane
        t={t}
        cluster={cluster}
        band={B}
        myCall={myCall}
        isDupe={(spotCall, spotBand) => Boolean(workedBands.get(spotCall)?.has(spotBand))}
        isMult={(spotCall, spotBand) => (def ? newMults(def, taken, spotCall, spotBand).length > 0 : newCountry(spotCall))}
        multHint={def ? t.cdSpotMult : t.qdSpotNewCountry}
        dupeText={def ? t.contestDupe : t.qdWorked}
        setCall={setCall}
      />
        </div>
      </div>
    </aside>
  );
}

type T = (typeof STRINGS)["it"];

// ------------------------------------------------------------- controllo
function CheckPane({
  t,
  call,
  valid,
  dupe,
  newMults: nm,
  info,
  bands,
  band,
  log,
  setCall,
  normal = false,
}: {
  t: T;
  normal?: boolean;
  call: string;
  valid: boolean;
  dupe: boolean;
  newMults: string[];
  info: ReturnType<typeof lookupDxcc>;
  bands: Set<string> | undefined;
  band: string;
  log: ContestQso[];
  setCall: (call: string) => void;
}) {
  const partials = useMemo(() => {
    if (call.length < 2) return { log: [] as string[], scp: [] as string[], n1: [] as string[] };
    const fromLog = [...new Set(log.map((q) => q.call.toUpperCase()))].filter((x) => x !== call && x.includes(call)).slice(0, 8);
    const scp = scpPartial(call, 16).filter((x) => x !== call && !fromLog.includes(x)).slice(0, 12);
    // N+1: nominativi che differiscono di una sola lettera (dal log e dall'SCP)
    const logCalls = [...new Set(log.map((q) => q.call.toUpperCase()))];
    const n1 = call.length >= 3
      ? [...logCalls.filter((x) => nearOne(x, call)), ...scpNearest(call, 8).filter((x) => x !== call)]
          .filter((x, i, arr) => arr.indexOf(x) === i && !fromLog.includes(x) && !scp.includes(x))
          .slice(0, 8)
      : [];
    return { log: fromLog, scp, n1 };
  }, [call, log]);

  const status = !valid ? null : dupe ? "dupe" : nm.length ? "mult" : "ok";
  return (
    <section className="cd-pane cd-check">
      <div className="cd-check-row">
        <span className={`cd-call${status ? ` cd-call-${status}` : ""}`}>{call || "—"}</span>
        {status === "dupe" && <b className="cd-badge cd-badge-dupe">{fill(normal ? t.qdWorked : t.contestDupe, { B: band })}</b>}
        {status === "mult" && <b className="cd-badge cd-badge-mult">{normal ? t.qdNewCountry : fill(t.cdNewMult, { M: nm.join(" ") })}</b>}
        {status === "ok" && <b className="cd-badge cd-badge-ok">{t.cdNewQso}</b>}
      </div>
      {info && (
        <div className="cd-info">
          {info.name} · {info.continent} · CQ {info.cqZone} · ITU {info.ituZone}
        </div>
      )}
      <div className="cd-bands" aria-label={t.cdWorkedBands}>
        {DOCK_BANDS.map((b) => (
          <span
            key={b}
            className={`cd-band${bands?.has(b) ? " cd-band-worked" : ""}${b === band ? " cd-band-cur" : ""}`}
            title={bands?.has(b) ? t.cdWorkedHere : ""}
          >
            {b.replace("M", "")}
          </span>
        ))}
      </div>
      {partials.n1.length > 0 && (
        <div className="cd-partials" aria-label="N+1">
          <span className="cd-n1-label">N+1</span>
          {partials.n1.map((p) => (
            <button key={`n${p}`} type="button" className="cd-partial cd-partial-n1" onClick={() => setCall(p)} title={t.cdN1Hint}>
              {p}
            </button>
          ))}
        </div>
      )}
      {(partials.log.length > 0 || partials.scp.length > 0) && (
        <div className="cd-partials" aria-label={t.cdPartials}>
          {partials.log.map((p) => (
            <button key={`l${p}`} type="button" className="cd-partial cd-partial-log" onClick={() => setCall(p)} title={t.cdInLog}>
              {p}
            </button>
          ))}
          {partials.scp.map((p) => (
            <button key={`s${p}`} type="button" className="cd-partial" onClick={() => setCall(p)} title="SCP">
              {p}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------- riepilogo
function Summary({ t, language, c }: { t: T; language: Language; c: ContestState }) {
  const s = useMemo(() => (c.def ? bandSummary(c.def, c.log) : null), [c.def, c.log]);
  if (!s || s.rows.length === 0) return null;
  return (
    <section className="cd-pane cd-summary">
      <table>
        <thead>
          <tr>
            <th>{t.cdBand}</th>
            <th>QSO</th>
            {s.labels.map((m, i) => (
              <th key={i}>{m.label[language]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...s.rows, s.total].map((r) => (
            <tr key={r.band} className={r.band === "TOT" ? "cd-total" : ""}>
              <td>{r.band}</td>
              <td>{r.qsos}</td>
              {r.mults.map((n, i) => (
                <td key={i}>{s.labels[i].perBand || r.band === "TOT" ? n : ""}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ------------------------------------------------------------- log
type EditField = "call" | "exRcvd" | "rstRcvd";
function LogPane({ t, c, setCall, normal = false }: { t: T; c: LogStore; setCall: (call: string) => void; normal?: boolean }) {
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState<{ i: number; field: EditField; value: string } | null>(null);
  const [armed, setArmed] = useState<number | null>(null);
  useEffect(() => {
    if (armed == null) return;
    const id = window.setTimeout(() => setArmed(null), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);

  // doppi nel log: stesso nominativo già presente prima sulla stessa banda
  const rows = useMemo(() => {
    const seen = new Set<string>();
    const all = c.log.map((q, i) => {
      const k = `${q.call.toUpperCase()}|${q.band.toUpperCase()}`;
      const dupe = seen.has(k);
      seen.add(k);
      return { q, i, dupe };
    });
    const f = query.trim().toUpperCase();
    return all.filter((r) => !f || r.q.call.includes(f) || r.q.exRcvd.includes(f) || Boolean(r.q.note?.toUpperCase().includes(f))).reverse();
  }, [c.log, query]);

  const save = () => {
    if (!edit) return;
    const v = edit.value.trim().toUpperCase();
    if (edit.field === "call" && !/^[A-Z0-9/]{3,15}$/.test(v)) return setEdit(null);
    c.update(edit.i, { [edit.field]: v });
    setEdit(null);
  };

  const cell = (i: number, field: EditField, value: string, isCall: boolean) =>
    edit && edit.i === i && edit.field === field ? (
      <td>
        <input
          className="cd-edit"
          autoFocus
          value={edit.value}
          onChange={(e) => setEdit({ ...edit, value: e.currentTarget.value.toUpperCase() })}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") setEdit(null);
          }}
          onBlur={save}
        />
      </td>
    ) : (
      <td
        className={isCall ? "cd-cell-call" : undefined}
        title={t.cdEditHint}
        onClick={isCall ? () => setCall(value) : undefined}
        onDoubleClick={() => setEdit({ i, field, value })}
      >
        {value}
      </td>
    );

  return (
    <section className="cd-pane cd-log">
      <div className="cd-pane-head">
        <span>{fill(t.cdLogTitle, { N: c.log.length })}</span>
        <input className="cd-search" value={query} placeholder={t.cdSearch} onChange={(e) => setQuery(e.currentTarget.value)} spellCheck={false} />
      </div>
      <div className="cd-table-wrap">
        <table className="cd-table">
          <thead>
            <tr>
              <th>#</th>
              <th>UTC</th>
              <th>{t.cdBand}</th>
              <th>kHz</th>
              <th>{t.keyerCall}</th>
              <th>{t.cdSent}</th>
              <th>{t.cdRcvd}</th>
              <th>D</th>
              <th aria-label={t.cdDelete} />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ q, i, dupe }) => (
              <tr key={`${q.at}${i}`} className={dupe ? "cd-row-dupe" : ""} title={q.note || undefined}>
                <td>{i + 1}</td>
                <td>{hhmm(q.at)}</td>
                <td>{q.band.replace("M", "")}</td>
                <td>{q.mhz ? (q.mhz * 1000).toFixed(1) : ""}</td>
                {cell(i, "call", q.call, true)}
                <td>{normal ? q.rstSent : q.exSent}</td>
                {normal ? cell(i, "rstRcvd", q.rstRcvd, false) : cell(i, "exRcvd", q.exRcvd, false)}
                <td>{dupe ? "D" : ""}</td>
                <td>
                  <button
                    type="button"
                    className={`cd-del${armed === i ? " cd-del-armed" : ""}`}
                    title={armed === i ? t.cdDeleteSure : t.cdDelete}
                    onClick={() => {
                      if (armed !== i) return setArmed(i);
                      c.remove(i);
                      setArmed(null);
                    }}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="cd-empty">{t.cdLogEmpty}</p>}
      </div>
    </section>
  );
}

// ------------------------------------------------------------- attività (DX cluster)
function ActivityPane({
  t,
  cluster,
  band,
  myCall,
  isDupe,
  isMult,
  multHint,
  dupeText,
  setCall,
}: {
  t: T;
  multHint: string;
  dupeText: string;
  cluster: ClusterHook;
  band: string;
  myCall: string;
  isDupe: (call: string, band: string) => boolean;
  isMult: (call: string, band: string) => boolean;
  setCall: (call: string) => void;
}) {
  const [allBands, setAllBands] = useState(false);
  const [neededOnly, setNeededOnly] = useState(false);
  const [cmd, setCmd] = useState("");
  const [msg, setMsg] = useState("");

  const list = useMemo(() => {
    return cluster.spots
      .filter((s) => inCwSegment(s.khz))
      .map((s) => {
        const b = bandOfKhz(s.khz);
        const dupe = isDupe(s.call, b);
        const mult = !dupe && isMult(s.call, b);
        return { ...s, band: b, dupe, mult };
      })
      .filter((s) => s.call !== myCall.toUpperCase())
      .filter((s) => allBands || !band || s.band === band)
      .filter((s) => !neededOnly || !s.dupe)
      .sort((a, b) => a.khz - b.khz);
  }, [cluster.spots, allBands, band, neededOnly, isDupe, isMult, myCall]);

  const st = cluster.state;
  const lamp = st.connected ? "on" : st.connecting ? "wait" : "off";

  const grab = (khz: number, spotCall: string) => {
    setCall(spotCall);
    void window.deepcw?.cat?.qsy(Math.round(khz * 1000));
  };

  return (
    <section className="cd-pane cd-activity">
      <div className="cd-pane-head">
        <span className={`cd-lamp cd-lamp-${lamp}`} title={st.error || st.host} />
        <span>{fill(t.cdActivity, { B: allBands ? t.cdAllBands : band || "—" })}</span>
        <label className="cd-check-label">
          <input type="checkbox" checked={allBands} onChange={(e) => setAllBands(e.currentTarget.checked)} />
          {t.cdAllBands}
        </label>
        <label className="cd-check-label">
          <input type="checkbox" checked={neededOnly} onChange={(e) => setNeededOnly(e.currentTarget.checked)} />
          {t.cdNeeded}
        </label>
        {cluster.available &&
          (st.connected || st.connecting ? (
            <button type="button" className="cd-chip" onClick={cluster.disconnect}>
              {t.cdDisconnect}
            </button>
          ) : (
            <button
              type="button"
              className="cd-chip cd-on"
              onClick={async () => {
                const r = await cluster.connect();
                setMsg(r.ok ? "" : r.error === "nominativo" ? t.cdNeedCall : r.error ?? "");
              }}
            >
              {t.cdConnect}
            </button>
          ))}
      </div>
      {(msg || st.error) && !st.connected && <p className="cd-empty">{msg || st.error}</p>}
      <div className="cd-table-wrap">
        <table className="cd-table cd-spots">
          <thead>
            <tr>
              <th>kHz</th>
              <th>{t.keyerCall}</th>
              <th>′</th>
              <th>{t.cdSpotter}</th>
              <th>{t.cdNote}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr
                key={`${s.call}${s.khz}`}
                className={`cd-spot${s.dupe ? " cd-spot-dupe" : s.mult ? " cd-spot-mult" : " cd-spot-new"}`}
                onClick={() => grab(s.khz, s.call)}
                title={s.dupe ? fill(dupeText, { B: s.band }) : s.mult ? multHint : t.cdSpotNew}
              >
                <td>{s.khz.toFixed(1)}</td>
                <td className="cd-cell-call">{s.call}</td>
                <td>{Math.max(0, Math.round((cluster.now - s.at) / 60000))}</td>
                <td>{s.spotter}</td>
                <td className="cd-comment">{s.comment}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p className="cd-empty">{cluster.available ? (st.connected ? t.cdNoSpots : t.cdClusterOff) : t.cdClusterApp}</p>}
      </div>
      {st.connected && (
        <form
          className="cd-cmd"
          onSubmit={(e) => {
            e.preventDefault();
            if (cmd.trim()) void cluster.send(cmd.trim());
            setCmd("");
          }}
        >
          <input value={cmd} placeholder={t.cdCmdHint} onChange={(e) => setCmd(e.currentTarget.value)} spellCheck={false} />
        </form>
      )}
    </section>
  );
}
