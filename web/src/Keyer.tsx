// Keyer CW (IU6CWS): riga di scrittura, tasti F1-F6 con segnaposto,
// velocità, e impostazioni della porta seriale. La manipolazione vera la fa
// il processo principale di Electron (app/keyer.js) alzando DTR o RTS.
import { NativeSelect } from "@mantine/core";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CALLSIGN_RE,
  bridge,
  expandMacro,
  formatMhz,
  loggerBridge,
  mldxBridge,
  useLoggerConfig,
  useLoggerEnabled,
  useLoggerName,
  useMldxRadio,
  withLog,
  type KeyerSettings,
} from "./hooks/useKeyer";
import type { KeyerPortInfo, KeyerStatus, LoggerConfig, LoggerPreset, QrzInfo } from "./i18n";
import { STRINGS, type Language } from "./i18n";
import { workedStore, type StationSettings } from "./hooks/useStation";
import { DxInfo } from "./Station";
import type { ContestState } from "./hooks/useContest";
import { contestMacros, expandContestText, sentExchange, sentForLog } from "./contests";
import type { QsoLogState } from "./hooks/useQsoLog";

// ---------------------------------------------------------------- barra
type KeyerBarProps = {
  language: Language;
  settings: KeyerSettings;
  status: KeyerStatus | null;
  call: string;
  setCall: (call: string) => void;
  // IU6CWS 1.7.0
  station: StationSettings;
  band: string;
  /** WPM della stazione ascoltata (null se non stimato). */
  stationWpm?: number | null;
  /** Rapporto e numero letti dal testo: riempiono i campi vuoti. */
  suggest?: { rst: string; nr: string; rev: number } | null;
  /** Dopo la registrazione del QSO. */
  onLogged?: () => void;
  /** Contest in corso (2.0.0): macro, scambio, doppi. */
  contest?: ContestState;
  /** Frequenza della radio (MHz) per il log del contest. */
  mhz?: number | null;
  /** Scambio previsto (log precedente, zona dal paese): si usa se il campo resta vuoto. */
  prefill?: string;
  /** Log dei QSO normali (2.0.1): ci finiscono i QSO registrati fuori dal contest. */
  qsoLog?: QsoLogState;
};

type LogState = { kind: "idle" | "info" | "ok" | "error"; text: string };

const IS_MAC = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);

const LOOKUP_INFO_KEYS = ["Name", "First", "FirstName", "Last", "LastName", "QTH", "City", "Country", "DXCC"];

export function KeyerBar({
  language,
  settings,
  status,
  call,
  setCall,
  station,
  band,
  stationWpm = null,
  suggest = null,
  onLogged,
  contest,
  mhz = null,
  prefill = "",
  qsoLog,
}: KeyerBarProps) {
  const t = STRINGS[language];
  const [text, setText] = useState("");
  const [lastSent, setLastSent] = useState("");
  const [rstSent, setRstSent] = useState(settings.rst);
  const [rstRcvd, setRstRcvd] = useState("");
  const [nrRcvd, setNrRcvd] = useState("");
  // numero progressivo mandato a questa stazione: cresce solo quando il QSO è registrato
  const [nrSent, setNrSent] = useState<string | null>(null);
  const [autoCq, setAutoCq] = useState(false);
  const [note, setNote] = useState("");
  const nrRcvdRef = useRef<HTMLInputElement | null>(null);
  const [logState, setLogState] = useState<LogState>({ kind: "idle", text: "" });
  const [logging, setLogging] = useState(false);
  const connected = Boolean(status?.port);
  const busy = Boolean(status?.busy);
  const mldx = mldxBridge();
  const logName = useLoggerName();
  const [loggerOn, setLoggerOn] = useLoggerEnabled();
  // QRZ.com (2.0.0): dati del nominativo e risultato di LoTW
  const [qrz, setQrz] = useState<QrzInfo | null>(null);
  const [lotwState, setLotwState] = useState<{ ok: boolean; text: string } | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const callRef = useRef(call);
  callRef.current = call;
  // contest in corso: le macro F1-F6 diventano quelle di gara
  const contestRef = useRef(contest);
  contestRef.current = contest;
  const qsoLogRef = useRef(qsoLog);
  qsoLogRef.current = qsoLog;
  const contestDef = contest?.def ?? null;
  // AutoSend (RUN): parte del nominativo già trasmessa mentre lo scrivi
  const autoSentRef = useRef<string | null>(null);
  // nominativo com'era quando è partito lo scambio (per il "call change")
  const callAtExchRef = useRef<string | null>(null);
  const prefillRef = useRef(prefill);
  prefillRef.current = prefill;
  const macros = contestDef ? contestMacros(contestDef, contest?.sp, contest?.sp ? contest?.spMacros : contest?.runMacros) : settings.macros;
  const isDupe = Boolean(contestDef && contest && CALLSIGN_RE.test(call) && contest.isDupe(call, band));

  useEffect(() => {
    void bridge()?.setWpm(settings.wpm);
  }, [settings.wpm, connected]);

  // Il rapporto inviato riparte dal valore di default a ogni nuovo nominativo.
  useEffect(() => {
    setRstSent(settings.rst);
  }, [settings.rst]);

  // Nominativo cancellato: si riparte da campi vuoti.
  useEffect(() => {
    if (call) return;
    setRstRcvd("");
    setNrRcvd("");
    setNrSent(null);
    autoSentRef.current = null;
    callAtExchRef.current = null;
  }, [call]);

  // Rapporto e numero letti dal testo decodificato: solo nei campi vuoti.
  useEffect(() => {
    if (!suggest) return;
    if (suggest.rst) setRstRcvd((v) => v || suggest.rst);
    if (suggest.nr) setNrRcvd((v) => v || suggest.nr);
  }, [suggest]);

  // Nominativo valido → ricerca su QRZ.com (se impostata).
  useEffect(() => {
    setQrz(null);
    const online = window.deepcw?.online;
    if (!online || !CALLSIGN_RE.test(call)) return;
    const id = window.setTimeout(() => {
      void online.qrzLookup(call).then((r) => {
        if (r.ok && r.call?.toUpperCase() === callRef.current.toUpperCase()) setQrz(r);
      });
    }, 600);
    return () => window.clearTimeout(id);
  }, [call]);
  useEffect(() => {
    const online = window.deepcw?.online;
    if (!online) return;
    return online.onLotw((r) =>
      setLotwState({ ok: r.ok, text: (r.ok ? t.onLotwDone : t.onLotwError).replace("{M}", `${r.call ? `${r.call} · ` : ""}${r.message ?? r.error ?? ""}`) }),
    );
  }, [t]);

  // Nominativo valido → scheda aperta in automatico in MacLoggerDX.
  useEffect(() => {
    if (!mldx || !CALLSIGN_RE.test(call)) return;
    const id = window.setTimeout(() => {
      void mldx.lookup(call).then((r) => {
        if (!r.ok && r.error === "disabled") return;
        if (!r.ok) {
          setLogState({ kind: "error", text: r.error === "not_running" ? withLog(t.logNotRunning, logName) : `${withLog(t.logError, logName)}: ${r.error ?? ""}` });
        } else {
          setLogState({ kind: "idle", text: "" });
        }
      });
    }, 700);
    return () => window.clearTimeout(id);
  }, [call, mldx, t, logName]);

  // Dati del lookup (nome, paese) dal broadcast UDP di MacLoggerDX.
  useEffect(() => {
    if (!mldx) return;
    return mldx.on("mldx:lookup", ((fields: Record<string, string>) => {
      const reported = (fields.Call ?? fields.CALL ?? "").toUpperCase();
      if (reported && reported !== callRef.current) return;
      const worked = fields.Worked ? t.workedBefore[fields.Worked] ?? fields.Worked : "";
      const info = [...LOOKUP_INFO_KEYS.map((k) => fields[k]), worked].filter(Boolean).join(" · ");
      if (info) setLogState({ kind: "info", text: info });
    }) as (p: never) => void);
  }, [mldx, t]);

  const logQso = useCallback(async () => {
    if (!mldx) return;
    if (!CALLSIGN_RE.test(call)) {
      setLogState({ kind: "error", text: t.logNeedCall });
      return;
    }
    setLogging(true);
    const c = contestRef.current;
    const def = c?.def ?? null;
    const exSent = def && c ? sentForLog(def, c.my, settingsRef.current.nr) : nrSent ?? "";
    const exRcvd = nrRcvd || (def ? prefillRef.current : "");
    const r = await mldx.log({
      call,
      rstSent,
      rstRcvd,
      note,
      myCall: settingsRef.current.myCall,
      nrSent: exSent,
      nrRcvd: exRcvd,
      ...(def?.adif ? { contestId: def.adif } : {}),
    });
    setLogging(false);
    if (r.ok) {
      // 2.0.0: dice dove è finito il QSO (programma di log, file ADIF, UDP)
      const where = [
        r.logger !== false ? logName : "",
        r.file ? t.qlSavedFile : "",
        r.udp ? t.qlSavedUdp : "",
        r.qrz ? t.onQrzSaved : "",
      ].filter(Boolean);
      if (r.qrz === false) setLotwState({ ok: false, text: t.onQrzFailed.replace("{E}", r.qrzError ?? "") });
      else if (r.lotw === "pending") setLotwState({ ok: true, text: t.onLotwRunning });
      const off = r.loggerError === "disabled";
      const missing = r.logger === false ? ` · ${withLog(off ? t.loggerOffNote : t.qlLoggerMissing, logName)}` : "";
      setLogState({
        kind: r.logger === false && !off ? "info" : "ok",
        text: `${withLog(t.logDone, where.join(" + ") || logName)}: ${call}${missing}`,
      });
      workedStore.add(call, band);
      if (def && c) {
        c.add({ at: new Date().toISOString(), call, mhz, band, rstSent, exSent, rstRcvd, exRcvd });
        if (def.serial(c.my)) settingsRef.current.setNr((n) => n + 1);
      } else {
        qsoLogRef.current?.add({ at: new Date().toISOString(), call, mhz, band, rstSent, exSent, rstRcvd, exRcvd, note });
        if (nrSent != null) settingsRef.current.setNr((n) => n + 1);
      }
      setCall("");
      setRstRcvd("");
      setNrRcvd("");
      setNrSent(null);
      setNote("");
      setRstSent(settingsRef.current.rst);
      onLogged?.();
    } else {
      setLogState({ kind: "error", text: r.error === "not_running" ? withLog(t.logNotRunning, logName) : `${withLog(t.logError, logName)}: ${r.error ?? ""}` });
    }
  }, [call, mldx, note, rstRcvd, rstSent, nrRcvd, nrSent, band, onLogged, setCall, t, logName, mhz]);

  const transmit = useCallback((raw: string) => {
    const k = bridge();
    const clean = raw.replace(/\s+/g, " ").trim();
    if (!k || !clean) return;
    void k.send(" " + clean);
    setLastSent((prev) => (busy ? `${prev} ${clean}` : clean).slice(-300));
  }, [busy]);

  const sendMacro = useCallback(
    (index: number) => {
      const s = settingsRef.current;
      const c = contestRef.current;
      const def = c?.def ?? null;
      const macro = (def ? contestMacros(def, c?.sp, c?.sp ? c?.spMacros : c?.runMacros) : s.macros)[index];
      if (!macro) return;
      // {EXCH}: scambio del contest (5NN + zona, numero, provincia...)
      const exch = def && c ? sentExchange(def, c.my, s.nr, c.cut) : "";
      const body = expandMacro(def ? expandContestText(macro.text, def, exch) : macro.text, { myCall: s.myCall, call: callRef.current, rst: s.rst, nr: s.nr });
      transmit(body);
      // il numero si ripete uguale finché il QSO non è registrato
      if (/\{NR\}/i.test(macro.text)) setNrSent(String(s.nr).padStart(3, "0"));
      // in gara: scambio mandato (il numero conta solo se il contest lo usa)
      if (def && c && /\{EXCH\}/i.test(macro.text)) {
        setNrSent(def.serial(c.my) ? String(s.nr).padStart(3, "0") : "");
        if (/\{CALL\}/i.test(macro.text)) callAtExchRef.current = callRef.current;
      }
    },
    [transmit],
  );

  // ---- CQ automatico: F1, poi pausa, poi di nuovo, finché qualcuno risponde
  const autoCqFirst = useRef(false);
  useEffect(() => {
    if (!autoCq) return;
    if (!connected) {
      setAutoCq(false);
      return;
    }
    if (busy) return;
    const delay = autoCqFirst.current ? 0 : station.autoCqSeconds * 1000;
    autoCqFirst.current = false;
    const id = window.setTimeout(() => sendMacro(0), delay);
    return () => window.clearTimeout(id);
  }, [autoCq, busy, connected, sendMacro, station.autoCqSeconds]);
  // una risposta (nominativo scritto o cliccato) ferma il CQ automatico
  useEffect(() => {
    if (call) setAutoCq(false);
  }, [call]);
  const toggleAutoCq = () => {
    autoCqFirst.current = !autoCq;
    setAutoCq(!autoCq);
  };

  // ---- ESM: Invio manda il messaggio giusto per la fase del QSO
  const esmActive = station.esm && connected;
  const enterInCall = () => {
    if (!esmActive) {
      void logQso();
      return;
    }
    // contest in S&P: Invio sul nominativo manda il mio nominativo
    if (contestRef.current?.def && contestRef.current.sp) {
      if (CALLSIGN_RE.test(call)) {
        sendMacro(0);
        nrRcvdRef.current?.focus();
      }
      return;
    }
    if (!CALLSIGN_RE.test(call)) {
      if (!call) sendMacro(0); // CQ
      return;
    }
    if (nrSent == null) {
      const c = contestRef.current;
      const sent = autoSentRef.current;
      if (c?.def && sent && sent === call) {
        // AutoSend: il nominativo è già partito, manca solo lo scambio
        const s = settingsRef.current;
        transmit(sentExchange(c.def, c.my, s.nr, c.cut));
        setNrSent(c.def.serial(c.my) ? String(s.nr).padStart(3, "0") : "");
        callAtExchRef.current = call;
      } else sendMacro(2); // nominativo + rapporto
    }
    nrRcvdRef.current?.focus();
  };

  // AutoSend (RUN, contest): il nominativo parte mentre lo scrivi
  const onCallTyped = (next: string) => {
    const c = contestRef.current;
    const mode = c?.autoSend ?? 0;
    const k = bridge();
    if (!c?.def || c.sp || !mode || !k || !connected || !esmActive || nrSent != null) return;
    const sent = autoSentRef.current;
    if (sent == null) {
      // N1MM: parte alla prima lettera dopo il numero; altrimenti dopo N caratteri
      const ready =
        !next.includes("/") &&
        (mode < 0 ? /\d[A-Z]$/.test(next) && /[A-Z]/.test(next.slice(0, -2)) : next.length >= mode && /\d/.test(next));
      if (ready) {
        autoSentRef.current = next;
        void k.send(" " + next);
        setAutoCq(false);
      }
    } else if (next.startsWith(sent) && next.length > sent.length) {
      void k.send(next.slice(sent.length));
      autoSentRef.current = next;
    }
  };
  const enterInExchange = () => {
    if (!esmActive) {
      void logQso();
      return;
    }
    const c = contestRef.current;
    // RUN: se hai corretto il nominativo dopo lo scambio, prima lo ripete giusto (call change)
    if (c?.def && !c.sp && callAtExchRef.current && callAtExchRef.current !== call && CALLSIGN_RE.test(call)) transmit(call);
    // S&P: scambio (5NN + ...) e registra; RUN: TU e registra
    sendMacro(c?.def && c.sp ? 1 : 3);
    void logQso();
  };

  // F1-F6, Esc e Cmd/Ctrl+L funzionano ovunque nella finestra.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAutoCq(false);
        void bridge()?.stop();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "l" && mldx) {
        event.preventDefault();
        void logQso();
        return;
      }
      const m = /^F([1-6])$/.exec(event.key);
      if (m && connected) {
        event.preventDefault();
        if (m[1] !== "1") setAutoCq(false);
        sendMacro(Number(m[1]) - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [connected, logQso, mldx, sendMacro]);

  // Parte già trasmessa in grigio, parte ancora in coda in evidenza.
  const pending = (status?.pending ?? "").trim();
  const shown = lastSent;
  const doneLen = busy && pending ? Math.max(0, shown.length - pending.length) : shown.length;
  const upper = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);

  return (
    <div className="keyer">

      {!connected ? (
        <div className="keyer-off">{t.keyerOff}</div>
      ) : (
        <>
          <div className="keyer-row">
            <span className={`keyer-led${busy ? " keyer-led-tx" : ""}`} aria-label={t.keyerTx} />
            <div className="keyer-macros">
              {macros.map((m, i) => (
                <button
                  key={i}
                  type="button"
                  className="ghost keyer-macro"
                  onClick={() => {
                    if (i !== 0) setAutoCq(false);
                    sendMacro(i);
                  }}
                  title={m.text}
                >
                  <span className="keyer-fkey">F{i + 1}</span> {m.label}
                </button>
              ))}
              <button
                type="button"
                className={`ghost keyer-macro${autoCq ? " ghost-on keyer-autocq" : ""}`}
                onClick={toggleAutoCq}
                title={`F1 · ${station.autoCqSeconds} ${t.seconds}`}
              >
                {t.autoCq}
              </button>
            </div>
            <div className="keyer-wpm" role="group" aria-label="WPM">
              <button
                type="button"
                className={`ghost ghost-square keyer-follow${station.followWpm ? " ghost-on" : ""}`}
                onClick={() => station.setFollowWpm(!station.followWpm)}
                title={`${t.followTitle}${stationWpm ? ` (${stationWpm} WPM)` : ""}`}
              >
                {t.followShort}
              </button>
              <button
                type="button"
                className="ghost ghost-square"
                onClick={() => {
                  station.setFollowWpm(false);
                  settings.setWpm((w) => Math.max(5, w - 1));
                }}
              >
                −
              </button>
              <span>{settings.wpm} WPM</span>
              <button
                type="button"
                className="ghost ghost-square"
                onClick={() => {
                  station.setFollowWpm(false);
                  settings.setWpm((w) => Math.min(60, w + 1));
                }}
              >
                +
              </button>
            </div>
          </div>
          <div className="keyer-row">
            <input
              className="keyer-input"
              value={text}
              placeholder={t.keyerType}
              spellCheck={false}
              onChange={(e) => setText(e.currentTarget.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  setAutoCq(false);
                  transmit(text);
                  setText("");
                }
              }}
            />
            <button type="button" className="ghost" onClick={() => { transmit(text); setText(""); }} disabled={!text.trim()}>
              {t.keyerSend}
            </button>
            <button type="button" className="ghost keyer-stop" onClick={() => void bridge()?.stop()} disabled={!busy}>
              {t.keyerStop}
            </button>
          </div>
          {shown && (
            <div className="keyer-tx">
              <span className="keyer-tx-label">{t.keyerTx}</span>
              <span className="keyer-tx-done">{shown.slice(0, doneLen)}</span>
              <span className="keyer-tx-pending">{shown.slice(doneLen)}</span>
            </div>
          )}
        </>
      )}
      <div className="keyer-qso">
        <div className="keyer-row keyer-log">
          <label className="keyer-call">
            <span>{t.keyerCall}</span>
            <input
              value={call}
              onChange={(e) => {
                const next = e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9/]/g, "");
                onCallTyped(next);
                setCall(next);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") enterInCall();
              }}
              spellCheck={false}
            />
          </label>
          <label className="keyer-call keyer-rst">
            <span>{t.logRstSent}</span>
            <input value={rstSent} onChange={(e) => setRstSent(upper(e.currentTarget.value))} spellCheck={false} />
          </label>
          <label className="keyer-call keyer-rst">
            <span>{t.logRstRcvd}</span>
            <input
              value={rstRcvd}
              placeholder="599"
              onChange={(e) => setRstRcvd(upper(e.currentTarget.value))}
              onKeyDown={(e) => {
                if (e.key === "Enter") enterInExchange();
              }}
              spellCheck={false}
            />
          </label>
          <label className="keyer-call keyer-rst">
            <span>{contestDef ? contestDef.label[language] : t.nrRcvd}</span>
            <input
              ref={nrRcvdRef}
              value={nrRcvd}
              placeholder={contestDef ? prefill : undefined}
              onChange={(e) =>
                setNrRcvd(
                  contestDef?.rcvd === "nameNr"
                    ? e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 16)
                    : e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6),
                )
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") enterInExchange();
              }}
              spellCheck={false}
            />
          </label>
          <label className="keyer-call keyer-note">
            <span>{t.logNote}</span>
            <input value={note} onChange={(e) => setNote(e.currentTarget.value)} spellCheck={false} />
          </label>
          {mldx && loggerOn !== null && (
            <button
              type="button"
              className={`ghost keyer-loggerbtn${loggerOn ? " keyer-loggerbtn-on" : ""}`}
              onClick={() => setLoggerOn(!loggerOn)}
              title={withLog(loggerOn ? t.loggerLinkOn : t.loggerLinkOff, logName)}
              aria-pressed={loggerOn}
            >
              <span className="keyer-loggerlamp" aria-hidden="true" />
              {logName}
            </button>
          )}
          {mldx && (
            <button
              type="button"
              className="ghost keyer-logbtn"
              onClick={() => void logQso()}
              disabled={logging || !call}
              title={IS_MAC ? "⌘L" : "Ctrl+L"}
            >
              {t.logButton}
            </button>
          )}
          {logState.text && <span className={`keyer-logstate keyer-logstate-${logState.kind}`}>{logState.text}</span>}
          {lotwState && <span className={`keyer-logstate keyer-logstate-${lotwState.ok ? "info" : "error"}`}>{lotwState.text}</span>}
          {qrz && (
            <span className="keyer-qrz" title="QRZ.com">
              <b>QRZ</b> {[qrz.name, [qrz.city, qrz.state].filter(Boolean).join(" "), qrz.country, qrz.grid].filter(Boolean).join(" · ")}
              {qrz.lotw && <span className="keyer-qrz-lotw">{t.qrzUsesLotw}</span>}
            </span>
          )}
          {contestDef && contest && (
            <span className="contest-status" title={contestDef.info[language]}>
              {isDupe && <b className="contest-dupe">{t.contestDupe.replace("{B}", band)}</b>}
              <span className="contest-name">{contestDef.name}</span>
              <span>
                {contest.stats.qsos} QSO · {contest.stats.rate60}/h
              </span>
            </span>
          )}
        </div>
        <DxInfo language={language} call={call} station={station} band={band} onPickCall={setCall} />
      </div>
    </div>
  );
}

/** Frequenza della radio letta da MacLoggerDX, per la barra in alto. */
export function RadioFrequency({ language }: { language: Language }) {
  const radio = useMldxRadio();
  const logName = useLoggerName();
  if (!mldxBridge()) return null;
  if (!radio) {
    return <span className="radio-freq radio-freq-none">{withLog(STRINGS[language].radioNone, logName)}</span>;
  }
  const via = radio.source === "applescript" ? "AppleScript" : radio.source === "log4om" ? "Remote control" : "UDP";
  return (
    <span className="radio-freq" title={`${radio.app || logName} ${via}`}>
      <span className="radio-freq-value">{formatMhz(radio.mhz)}</span>
      {radio.band && <span className="radio-freq-tag">{radio.band}</span>}
      {radio.mode && <span className="radio-freq-tag">{radio.mode}</span>}
    </span>
  );
}

// ---------------------------------------------------------- impostazioni
type KeyerSettingsPanelProps = {
  language: Language;
  settings: KeyerSettings;
  status: KeyerStatus | null;
  /** Contest in corso: si mostrano (e si cambiano) anche i suoi messaggi (2.0.0). */
  contest?: ContestState;
};

export function KeyerSettingsPanel({ language, settings, status, contest }: KeyerSettingsPanelProps) {
  const t = STRINGS[language];
  const logName = useLoggerName();
  const [ports, setPorts] = useState<KeyerPortInfo[]>([]);
  const [error, setError] = useState("");
  const connected = Boolean(status?.port);

  const refresh = useCallback(async () => {
    try {
      setPorts((await bridge()?.listPorts()) ?? []);
      setError("");
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const portOptions = [
    { value: "", label: t.keyerNoPort },
    ...ports.map((p) => ({ value: p.path, label: `${p.path.replace("/dev/", "")}${p.manufacturer ? ` · ${p.manufacturer}` : ""}` })),
  ];
  if (settings.portPath && !ports.some((p) => p.path === settings.portPath)) {
    portOptions.push({ value: settings.portPath, label: settings.portPath.replace("/dev/", "") });
  }

  const toggle = async () => {
    const k = bridge();
    if (!k) return;
    if (connected) {
      await k.close();
      return;
    }
    const r = await k.open(settings.portPath, settings.line);
    setError(r.ok ? "" : `${t.keyerError}: ${r.error ?? ""}`);
  };

  return (
    <section className="panel-group keyer-panel">
      <h2>{t.keyer}</h2>
      <NativeSelect
        label={t.keyerPort}
        data={portOptions}
        value={settings.portPath}
        onChange={(e) => settings.setPortPath(e.currentTarget.value)}
        disabled={connected}
      />
      <div className="panel-row">
        <NativeSelect
          label={t.keyerLine}
          style={{ flex: 1 }}
          data={[
            { value: "dtr", label: "DTR" },
            { value: "rts", label: "RTS" },
          ]}
          value={settings.line}
          onChange={(e) => settings.setLine(e.currentTarget.value === "rts" ? "rts" : "dtr")}
          disabled={connected}
        />
        <button type="button" className={`ghost${connected ? " ghost-on" : ""}`} onClick={() => void toggle()} disabled={!connected && !settings.portPath}>
          {connected ? t.keyerDisconnect : t.keyerConnect}
        </button>
      </div>
      <button type="button" className="ghost" onClick={() => void refresh()} disabled={connected}>
        {t.keyerRefresh}
      </button>
      {error && <p className="panel-hint keyer-error">{error}</p>}
      <p className="panel-hint">{withLog(t.keyerHint, logName)}</p>

      <label className="keyer-field">
        <span>{t.keyerMyCall}</span>
        <input value={settings.myCall} onChange={(e) => settings.setMyCall(e.currentTarget.value.toUpperCase())} spellCheck={false} />
      </label>
      <div className="panel-row">
        <label className="keyer-field" style={{ flex: 1 }}>
          <span>{t.keyerRst}</span>
          <input value={settings.rst} onChange={(e) => settings.setRst(e.currentTarget.value.toUpperCase())} spellCheck={false} />
        </label>
        <label className="keyer-field" style={{ flex: 1 }}>
          <span>{t.keyerNr}</span>
          <input
            type="number"
            min={1}
            value={settings.nr}
            onChange={(e) => settings.setNr(Math.max(1, Number(e.currentTarget.value) || 1))}
          />
        </label>
      </div>

      {contest?.def && (
        <>
          {([false, true] as const).map((sp) => {
            const list = contestMacros(contest.def!, sp, sp ? contest.spMacros : contest.runMacros);
            const custom = sp ? contest.spMacros : contest.runMacros;
            const set = (next: typeof list) => contest.setContestMacros(sp, next);
            return (
              <div key={String(sp)} className={`keyer-contest-macros${contest.sp === sp ? " keyer-contest-macros-on" : ""}`}>
                <h2>
                  {(sp ? t.keyerMacrosSp : t.keyerMacrosRun).replace("{C}", contest.def!.name)}
                  {contest.sp === sp && <span className="keyer-macros-active">{t.keyerMacrosActive}</span>}
                </h2>
                {list.map((m, i) => (
                  <div key={i} className="keyer-macro-edit">
                    <span className="keyer-fkey">F{i + 1}</span>
                    <input
                      className="keyer-macro-label"
                      value={m.label}
                      maxLength={6}
                      onChange={(e) => {
                        const label = e.currentTarget.value;
                        set(list.map((x, j) => (j === i ? { ...x, label } : x)));
                      }}
                    />
                    <textarea
                      rows={2}
                      value={m.text}
                      spellCheck={false}
                      onChange={(e) => {
                        const text = e.currentTarget.value.toUpperCase();
                        set(list.map((x, j) => (j === i ? { ...x, text } : x)));
                      }}
                    />
                  </div>
                ))}
                <div className="panel-row">
                  <span className="panel-hint" style={{ flex: 1, margin: 0 }}>
                    {sp ? t.keyerMacrosSpHint : t.keyerMacrosRunHint}
                  </span>
                  <button type="button" className="ghost" disabled={!custom} onClick={() => contest.setContestMacros(sp, null)}>
                    {t.keyerMacrosReset}
                  </button>
                </div>
              </div>
            );
          })}
          <p className="panel-hint">{t.keyerContestMacroHint}</p>
        </>
      )}

      <h2>{contest?.def ? t.keyerMacrosNormal : t.keyerMacros}</h2>
      {settings.macros.map((m, i) => (
        <div key={i} className="keyer-macro-edit">
          <span className="keyer-fkey">F{i + 1}</span>
          <input
            className="keyer-macro-label"
            value={m.label}
            maxLength={6}
            onChange={(e) => {
              const label = e.currentTarget.value;
              settings.setMacros((all) => all.map((x, j) => (j === i ? { ...x, label } : x)));
            }}
          />
          <textarea
            rows={2}
            value={m.text}
            spellCheck={false}
            onChange={(e) => {
              const text = e.currentTarget.value.toUpperCase();
              settings.setMacros((all) => all.map((x, j) => (j === i ? { ...x, text } : x)));
            }}
          />
        </div>
      ))}
      <p className="panel-hint">{t.keyerMacroHint}</p>
    </section>
  );
}

// ------------------------------------------- programma di log (Windows)
const PRESET_ORDER: LoggerPreset[] = ["log4om", "hrd", "n1mm", "custom"];

function PortField({ label, value, onCommit, hint }: { label: string; value: number; onCommit: (v: number) => void; hint?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="keyer-field" style={{ flex: 1 }}>
      <span>{label}</span>
      <input
        type="number"
        min={0}
        max={65535}
        value={text}
        title={hint}
        onChange={(e) => setText(e.currentTarget.value)}
        onBlur={() => {
          const n = Math.round(Number(text));
          if (Number.isFinite(n) && n >= 0 && n <= 65535 && n !== value) onCommit(n);
          else setText(String(value));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

export function LoggerSettingsPanel({ language, myCall }: { language: Language; myCall: string }) {
  const t = STRINGS[language];
  const config = useLoggerConfig();
  const [host, setHost] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const l = loggerBridge();

  useEffect(() => {
    if (config) setHost(config.host);
  }, [config]);

  // il mio nominativo va nel QSO come STATION_CALLSIGN
  useEffect(() => {
    const clean = myCall.toUpperCase().replace(/[^A-Z0-9/]/g, "").slice(0, 20);
    if (l && config && clean && config.myCall !== clean) void l.setConfig({ myCall: clean });
  }, [l, config, myCall]);

  if (!l || !config) return null;
  const update = (patch: Partial<LoggerConfig>) => {
    setResult(null);
    void l.setConfig(patch);
  };
  const choosePreset = (preset: LoggerPreset) => {
    const p = config.presets?.[preset];
    update(p ? { preset, host: p.host, qsoPort: p.qsoPort, qsoFormat: p.qsoFormat, radioPort: p.radioPort, remotePort: p.remotePort } : { preset });
  };
  const test = async () => {
    setResult(null);
    const r = await l.test();
    if (r.remote === false) {
      setResult({ ok: false, text: `${t.loggerTestFail} (${config.name} Remote control ${config.remotePort})` });
      return;
    }
    const radio = r.radio ? t.loggerTestRadio : t.loggerTestNoRadio;
    setResult({ ok: r.ok, text: r.remote ? `${t.loggerTestOk}, ${radio}` : radio.charAt(0).toUpperCase() + radio.slice(1) });
  };

  return (
    <section className="panel-group keyer-panel">
      <h2>{t.logger}</h2>
      <NativeSelect
        label={t.loggerProgram}
        data={PRESET_ORDER.map((p) => ({ value: p, label: p === "custom" ? t.loggerCustom : config.presets?.[p]?.name ?? p }))}
        value={config.preset}
        onChange={(e) => choosePreset(e.currentTarget.value as LoggerPreset)}
      />
      <div className="panel-row">
        <label className="keyer-field" style={{ flex: 2 }}>
          <span>{t.loggerHost}</span>
          <input
            value={host}
            spellCheck={false}
            onChange={(e) => setHost(e.currentTarget.value.trim())}
            onBlur={() => host !== config.host && update({ host })}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
            }}
          />
        </label>
        <PortField label={t.loggerQsoPort} value={config.qsoPort} onCommit={(qsoPort) => update({ qsoPort })} />
      </div>
      <NativeSelect
        label={t.loggerFormat}
        data={[
          { value: "adif", label: t.loggerFormatAdif },
          { value: "wsjtx", label: t.loggerFormatWsjtx },
        ]}
        value={config.qsoFormat}
        onChange={(e) => update({ qsoFormat: e.currentTarget.value === "wsjtx" ? "wsjtx" : "adif" })}
      />
      <div className="panel-row">
        <PortField label={t.loggerRadioPort} value={config.radioPort} onCommit={(radioPort) => update({ radioPort })} hint={t.loggerOff} />
        {config.preset === "log4om" && (
          <PortField label={t.loggerRemotePort} value={config.remotePort} onCommit={(remotePort) => update({ remotePort })} hint={t.loggerOff} />
        )}
      </div>
      <div className="panel-row">
        <button type="button" className="ghost" onClick={() => void test()}>
          {t.loggerTest}
        </button>
        {result && <span className={`keyer-logstate keyer-logstate-${result.ok ? "ok" : "error"}`}>{result.text}</span>}
      </div>
      <p className="panel-hint">{t.loggerHelp[config.preset]}</p>
    </section>
  );
}
