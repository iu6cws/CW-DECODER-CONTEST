// Strumenti di stazione senza interfaccia (IU6CWS 1.7.0): classi dei
// nominativi, battimento zero, memoria degli ultimi 32 s di audio.
import { useCallback, useEffect, useRef, useState } from "react";
import { SAMPLE_RATE } from "../const";
import { STRINGS, type Language, type MldxRadio } from "../i18n";
import { formatMhz, mldxBridge } from "./useKeyer";
import { workedStore, type Sideband, type StationSettings } from "./useStation";
import { scpKnown, scpNearest } from "../utils/dx";

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{([A-Z])\}/g, (_, k: string) => String(values[k] ?? ""));

/** Classi per i nominativi nel testo: sconosciuti all'SCP o già collegati. */
export function callsignInfoFor(station: StationSettings, band: string, language: Language) {
  const t = STRINGS[language];
  return (call: string) => {
    if (workedStore.isDupe(call, band)) return { className: "callsign-dupe", title: t.dupe };
    if (!station.scpOn) return {};
    const known = scpKnown(call);
    if (known !== false) return {};
    const near = scpNearest(call, 3);
    return {
      className: "callsign-unknown",
      title: near.length ? `${t.scpUnknown} · ${t.scpMaybe}: ${near.join(" ")}` : t.scpUnknown,
    };
  };
}

// ------------------------------------------------------- battimento zero
/** Frequenza della radio che porta il segnale sentito a `audioHz` sul tono CW. */
export function zeroBeatHz(radio: MldxRadio, audioHz: number, pitch: number, sideband: Sideband) {
  const lower =
    sideband === "lsb" || (sideband === "auto" && /CW-?R|CW-?L|LSB|CWR|CWL/i.test(radio.mode ?? ""));
  const delta = audioHz - pitch;
  return Math.round(radio.mhz * 1e6 + (lower ? -delta : delta));
}

export function useZeroBeat(radio: MldxRadio | null, station: StationSettings, language: Language, catOn = false) {
  const t = STRINGS[language];
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), 4000);
    return () => window.clearTimeout(id);
  }, [message]);
  // CAT diretto (1.9.0) se collegato, altrimenti il programma di log
  const available = catOn || Boolean(mldxBridge()?.qsy);
  const qsy = useCallback(
    async (audioHz: number) => {
      if (!radio) {
        setMessage({ ok: false, text: t.qsyNoRadio });
        return false;
      }
      const hz = zeroBeatHz(radio, audioHz, station.cwPitch, station.sideband);
      const cat = window.deepcw?.cat;
      const m = mldxBridge();
      const r = catOn && cat ? await cat.qsy(hz) : m?.qsy ? await m.qsy(hz, radio.mode || "CW") : null;
      if (!r) return false;
      setMessage(
        r.ok
          ? { ok: true, text: fill(t.qsyDone, { F: formatMhz(hz / 1e6) }) }
          : { ok: false, text: `${t.qsyFail}${r.error ? `: ${r.error}` : ""}` },
      );
      return r.ok;
    },
    [radio, station.cwPitch, station.sideband, t, catOn],
  );
  return { qsy, available, message };
}

// --------------------------------------------- memoria audio
const RING_SECONDS = 32;
const REPLAY_SECONDS = 30;

/** Tiene gli ultimi 32 s dell'audio del decoder. */
export function useReplayBuffer(stream: MediaStream | null, enabled: boolean) {
  const ringRef = useRef<{ data: Float32Array; write: number; filled: number }>({
    data: new Float32Array(RING_SECONDS * SAMPLE_RATE),
    write: 0,
    filled: 0,
  });

  useEffect(() => {
    ringRef.current.write = 0;
    ringRef.current.filled = 0;
    if (!stream || !enabled) return;
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    const source = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    proc.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const ring = ringRef.current;
      const n = ring.data.length;
      for (let i = 0; i < input.length; i++) {
        ring.data[ring.write] = input[i];
        ring.write = (ring.write + 1) % n;
      }
      ring.filled = Math.min(n, ring.filled + input.length);
    };
    source.connect(proc);
    proc.connect(mute);
    mute.connect(ctx.destination);
    return () => {
      proc.disconnect();
      source.disconnect();
      void ctx.close();
    };
  }, [stream, enabled]);

  /** Copia degli ultimi `seconds` secondi (o meno, se non ancora pieni). */
  const snapshot = useCallback((seconds = REPLAY_SECONDS) => {
    const ring = ringRef.current;
    const n = ring.data.length;
    const len = Math.min(ring.filled, Math.round(seconds * SAMPLE_RATE));
    const out = new Float32Array(len);
    const start = (ring.write - len + n) % n;
    for (let i = 0; i < len; i++) out[i] = ring.data[(start + i) % n];
    return out;
  }, []);

  return snapshot;
}

