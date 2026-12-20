// Stazione e contest (IU6CWS 1.7.0): impostazioni, paese/direzione/rotore del
// corrispondente, controllo nominativi, riascolto e ridecodifica degli ultimi
// 30 s, battimento zero.
import { NativeSelect } from "@mantine/core";
import { useCallback, useEffect, useRef, useState, type JSX } from "react";
import { SAMPLE_RATE } from "./const";
import { STRINGS, type Language } from "./i18n";
import { withLog } from "./hooks/useKeyer";
import {
  dxBridge,
  rotorBridge,
  useWorked,
  workedStore,
  type Sideband,
  type StationSettings,
} from "./hooks/useStation";
import {
  bearingDistance,
  locatorToLatLon,
  lookupDxcc,
  scpInfo,
  scpKnown,
  scpNearest,
  setScpText,
} from "./utils/dx";
import { runInferenceDetailed } from "./utils/inference";
import type { InferenceBackend } from "./utils/inferenceProtocol";

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{([A-Z])\}/g, (_, k: string) => String(values[k] ?? ""));

// ------------------------------------------------------------ impostazioni
type PanelProps = {
  language: Language;
  station: StationSettings;
  logName: string;
  /** Nominativo di chi usa l'app (2.0.0): lo stesso del keyer e del pannello radio. */
  myCall?: string;
  setMyCall?: (call: string) => void;
};

function NumberField({
  label,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="keyer-field" style={{ flex: 1 }}>
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
        onBlur={() => {
          const n = Math.round(Number(text));
          if (Number.isFinite(n) && n >= min && n <= max) onCommit(n);
          else setText(String(value));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="station-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function StationSettingsPanel({ language, station: s, logName, myCall, setMyCall }: PanelProps) {
  const t = STRINGS[language];
  const [rotorState, setRotorState] = useState("");
  const [scpState, setScpState] = useState("");
  const [sure, setSure] = useState(false);
  const [locatorText, setLocatorText] = useState(s.locator);
  const [hostText, setHostText] = useState(s.rotorHost);
  const worked = useWorked();
  const workedCount = Object.values(worked).reduce((n, l) => n + l.length, 0);
  const info = scpInfo();
  useEffect(() => setLocatorText(s.locator), [s.locator]);
  useEffect(() => setHostText(s.rotorHost), [s.rotorHost]);
  useEffect(() => {
    if (!sure) return;
    const id = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(id);
  }, [sure]);

  const readRotor = async () => {
    const r = rotorBridge();
    if (!r) return;
    setRotorState("…");
    const p = await r.position(s.rotorHost, s.rotorPort);
    setRotorState(p.ok && p.azimuth != null ? fill(t.rotorAt, { A: p.azimuth }) : t.rotorError);
  };

  const updateScp = async () => {
    const d = dxBridge();
    if (!d) return;
    setScpState(t.scpUpdating);
    const r = await d.scpUpdate();
    if (r.ok && r.text && setScpText(r.text)) setScpState(t.scpUpdated);
    else setScpState(`${t.scpFailed}${r.error ? `: ${r.error}` : ""}`);
  };

  return (
    <section className="panel-group keyer-panel">
      <h2>{t.station}</h2>
      {setMyCall && (
        <label className="keyer-field">
          <span>{t.keyerMyCall}</span>
          <input
            value={myCall ?? ""}
            maxLength={20}
            spellCheck={false}
            placeholder="IU6CWS"
            onChange={(e) => setMyCall(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9/]/g, ""))}
          />
        </label>
      )}
      <label className="keyer-field">
        <span>{t.locator}</span>
        <input
          value={locatorText}
          maxLength={6}
          spellCheck={false}
          onChange={(e) => setLocatorText(e.currentTarget.value.toUpperCase())}
          onBlur={() => (locatorToLatLon(locatorText) ? s.setLocator(locatorText) : setLocatorText(s.locator))}
        />
      </label>

      {rotorBridge() && (
        <>
          <Toggle label={`${t.rotor}: ${t.rotorOn.toLowerCase()}`} checked={s.rotorOn} onChange={s.setRotorOn} />
          {s.rotorOn && (
            <>
              <div className="panel-row">
                <label className="keyer-field" style={{ flex: 2 }}>
                  <span>{t.rotorHost}</span>
                  <input
                    value={hostText}
                    spellCheck={false}
                    onChange={(e) => setHostText(e.currentTarget.value.trim())}
                    onBlur={() => hostText && s.setRotorHost(hostText)}
                  />
                </label>
                <NumberField label={t.rotorPort} value={s.rotorPort} min={1} max={65535} onCommit={s.setRotorPort} />
              </div>
              <div className="panel-row">
                <button type="button" className="ghost" onClick={() => void readRotor()}>
                  {t.rotorTest}
                </button>
                {rotorState && <span className="keyer-logstate keyer-logstate-info">{rotorState}</span>}
              </div>
              <p className="panel-hint">{t.rotorHint}</p>
            </>
          )}
        </>
      )}

      <div className="panel-row">
        <NumberField label={t.cwPitch} value={s.cwPitch} min={300} max={1000} onCommit={s.setCwPitch} />
      </div>
      <NativeSelect
          label={t.sideband}
          data={[
            { value: "auto", label: t.sidebandAuto },
            { value: "usb", label: t.sidebandUsb },
            { value: "lsb", label: t.sidebandLsb },
          ]}
          value={s.sideband}
          onChange={(e) => s.setSideband(e.currentTarget.value as Sideband)}
        />
      <p className="panel-hint">{withLog(t.qsyHint, logName)}</p>

      <Toggle label={t.autoFill} checked={s.autoFill} onChange={s.setAutoFill} />
      <Toggle label={t.esm} checked={s.esm} onChange={s.setEsm} />
      {s.esm && <p className="panel-hint">{t.esmHint}</p>}
      <div className="panel-row">
        <NumberField label={`${t.autoCqEvery} (${t.seconds})`} value={s.autoCqSeconds} min={1} max={30} onCommit={s.setAutoCqSeconds} />
      </div>
      <Toggle label={t.followWpm} checked={s.followWpm} onChange={s.setFollowWpm} />
      <Toggle label={t.confidence} checked={s.showConfidence} onChange={s.setShowConfidence} />
      <Toggle label={t.autoCorrect} checked={s.autoCorrect} onChange={s.setAutoCorrect} />
      {s.autoCorrect && <p className="panel-hint">{t.autoCorrectHint}</p>}
      <Toggle label={t.lineBreaks} checked={s.lineBreaks} onChange={s.setLineBreaks} />
      {s.lineBreaks && <p className="panel-hint">{t.lineBreaksHint}</p>}

      <Toggle label={t.scp} checked={s.scpOn} onChange={s.setScpOn} />
      {s.scpOn && (
        <div className="panel-row">
          <span className="panel-hint" style={{ flex: 1, margin: 0 }}>
            {info.count > 0 ? fill(t.scpInfo, { N: info.count.toLocaleString(language), V: info.version || "?" }) : "…"}
          </span>
          {dxBridge() && (
            <button type="button" className="ghost" onClick={() => void updateScp()} disabled={scpState === t.scpUpdating}>
              {t.scpUpdate}
            </button>
          )}
        </div>
      )}
      {scpState && <p className="panel-hint">{scpState}</p>}

      <div className="panel-row">
        <span className="panel-hint" style={{ flex: 1, margin: 0 }}>
          {fill(t.workedCount, { N: workedCount })}
        </span>
        <button
          type="button"
          className={`ghost${sure ? " ghost-warn" : ""}`}
          onClick={() => {
            if (!sure) {
              setSure(true);
              return;
            }
            workedStore.reset();
            setSure(false);
          }}
        >
          {sure ? t.newContestSure : t.newContest}
        </button>
      </div>
      <Toggle label={t.updates} checked={s.updateCheck} onChange={s.setUpdateCheck} />
    </section>
  );
}

// -------------------------------------------- corrispondente: paese e rotore
type DxInfoProps = {
  language: Language;
  call: string;
  station: StationSettings;
  band: string;
  onPickCall: (call: string) => void;
};

export function DxInfo({ language, call, station, band, onPickCall }: DxInfoProps) {
  const t = STRINGS[language];
  const [rotorMsg, setRotorMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useWorked();
  useEffect(() => setRotorMsg(null), [call]);
  if (call.length < 3) return null;

  const dxcc = lookupDxcc(call);
  const home = locatorToLatLon(station.locator);
  const path = dxcc && home ? bearingDistance(home, dxcc) : null;
  const known = station.scpOn ? scpKnown(call) : null;
  const suggestions = known === false ? scpNearest(call, 4) : [];
  const dupe = workedStore.isDupe(call, band);
  const rotor = station.rotorOn ? rotorBridge() : undefined;

  const turn = async (azimuth: number) => {
    if (!rotor) return;
    setRotorMsg({ ok: true, text: fill(t.rotorTurning, { A: azimuth }) });
    const r = await rotor.turn(station.rotorHost, station.rotorPort, azimuth);
    if (!r.ok) setRotorMsg({ ok: false, text: t.rotorError });
  };

  return (
    <div className="dx-info">
      {dupe && <span className="dx-dupe">{t.dupe}</span>}
      {dxcc && (
        <span className="dx-country" title={`CQ ${dxcc.cqZone} · ITU ${dxcc.ituZone}`}>
          {dxcc.name} · {dxcc.continent} · CQ {dxcc.cqZone}
        </span>
      )}
      {path && (
        <span className="dx-path">
          {path.bearing}° · {path.km.toLocaleString(language)} km
        </span>
      )}
      {path && rotor && (
        <>
          <button type="button" className="ghost ghost-small" onClick={() => void turn(path.bearing)}>
            ↻ {t.rotorTurn} {path.bearing}°
          </button>
          <button
            type="button"
            className="ghost ghost-small"
            onClick={() => void turn((path.bearing + 180) % 360)}
            title={t.rotorLong}
          >
            {t.rotorLong} {(path.bearing + 180) % 360}°
          </button>
        </>
      )}
      {known === false && (
        <span className="dx-scp">
          {t.scpUnknown}
          {suggestions.length > 0 && <> · {t.scpMaybe}: </>}
          {suggestions.map((c) => (
            <button key={c} type="button" className="dx-suggest" onClick={() => onPickCall(c)}>
              {c}
            </button>
          ))}
        </span>
      )}
      {known === true && <span className="dx-scp-ok">SCP ✓</span>}
      {rotorMsg && <span className={`keyer-logstate keyer-logstate-${rotorMsg.ok ? "info" : "error"}`}>{rotorMsg.text}</span>}
    </div>
  );
}

// --------------------------------------------- riascolto e ridecodifica
const REPLAY_SECONDS = 30;

type Redecode = { label: string; text: string | null };

type ReplayPanelProps = {
  language: Language;
  snapshot: (seconds?: number) => Float32Array;
  filterFreq: number | null;
  filterWidth: number;
  backend: InferenceBackend;
  outputDeviceId: string;
  renderText: (text: string) => string | JSX.Element | Array<string | JSX.Element>;
};

export function ReplayControls({
  language,
  snapshot,
  filterFreq,
  filterWidth,
  backend,
  outputDeviceId,
  renderText,
}: ReplayPanelProps) {
  const t = STRINGS[language];
  const [playing, setPlaying] = useState(false);
  const [results, setResults] = useState<Redecode[] | null>(null);
  const [note, setNote] = useState("");
  const playRef = useRef<{ ctx: AudioContext; src: AudioBufferSourceNode } | null>(null);
  const runRef = useRef(0);

  const stopPlay = useCallback(() => {
    const p = playRef.current;
    playRef.current = null;
    if (p) {
      try {
        p.src.stop();
      } catch {
        /* già fermo */
      }
      void p.ctx.close();
    }
    setPlaying(false);
  }, []);
  useEffect(() => stopPlay, [stopPlay]);

  const play = async () => {
    if (playing) {
      stopPlay();
      return;
    }
    const audio = snapshot(REPLAY_SECONDS);
    if (audio.length < SAMPLE_RATE) {
      setNote(t.replayNoAudio);
      return;
    }
    setNote("");
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    const sink = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (outputDeviceId && sink.setSinkId) {
      try {
        await sink.setSinkId(outputDeviceId);
      } catch {
        /* uscita predefinita */
      }
    }
    const buffer = ctx.createBuffer(1, audio.length, SAMPLE_RATE);
    buffer.copyToChannel(audio, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    let node: AudioNode = src;
    // stessa banda del decoder, così si sente la stazione e non il resto
    if (filterFreq != null && filterWidth < 700) {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = filterFreq;
      bp.Q.value = filterFreq / Math.max(filterWidth, 120);
      src.connect(bp);
      node = bp;
    }
    const gain = ctx.createGain();
    gain.gain.value = 1.4;
    node.connect(gain);
    gain.connect(ctx.destination);
    src.onended = () => {
      if (playRef.current?.src === src) stopPlay();
    };
    src.start();
    playRef.current = { ctx, src };
    setPlaying(true);
  };

  const redecode = async () => {
    const audio = snapshot(REPLAY_SECONDS);
    if (audio.length < SAMPLE_RATE) {
      setNote(t.replayNoAudio);
      return;
    }
    setNote("");
    const run = ++runRef.current;
    const plan: { label: string; variant: "standard" | "alt"; width: number }[] = [
      { label: t.redecodeCurrent, variant: "standard", width: filterWidth },
      { label: t.redecodeAlt, variant: "alt", width: filterWidth },
      ...(filterFreq != null && filterWidth > 50
        ? [{ label: `${t.redecodeCurrent} · ${t.redecodeNarrow}`, variant: "standard" as const, width: 50 }]
        : []),
    ];
    const rows: Redecode[] = plan.map((p) => ({ label: p.label, text: null }));
    setResults([...rows]);
    for (let i = 0; i < plan.length; i++) {
      const r = await runInferenceDetailed(audio, filterFreq, plan[i].width, {
        lang: "en",
        backend,
        englishModelVariant: plan[i].variant,
      });
      if (run !== runRef.current) return;
      rows[i] = { ...rows[i], text: r.plainText.replace(/\s+/g, " ").trim() };
      setResults([...rows]);
    }
  };

  return (
    <>
      <button type="button" className={`ghost${playing ? " ghost-on" : ""}`} onClick={() => void play()}>
        {playing ? t.replayStop : t.replay}
      </button>
      <button type="button" className="ghost" onClick={() => void redecode()}>
        {t.redecode}
      </button>
      {note && <span className="keyer-logstate keyer-logstate-info">{note}</span>}
      {results && (
        <div className="redecode">
          <div className="redecode-head">
            <span>{t.redecodeTitle}</span>
            <button
              type="button"
              className="ghost ghost-small"
              onClick={() => {
                runRef.current++;
                setResults(null);
              }}
            >
              {t.close}
            </button>
          </div>
          {results.map((r) => (
            <div key={r.label} className="redecode-row">
              <span className="redecode-label">{r.label}</span>
              <span className="redecode-text">
                {r.text == null ? t.redecodeRunning : r.text ? renderText(r.text) : t.redecodeEmpty}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
