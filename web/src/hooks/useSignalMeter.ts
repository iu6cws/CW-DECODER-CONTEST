// Velocità e segnale della stazione agganciata (IU6CWS 1.7.0).
// - SNR (1.8.0): misurato sull'audio della radio, prima di HamNoise, come
//   potenza del tono contro il rumore 80-300 Hz più in là (utils/cwAnalysis).
// - WPM: dai tempi dei caratteri degli ultimi segmenti decodificati.
import { useEffect, useMemo, useState, type MutableRefObject } from "react";
import { OUTPUT_HOP_LENGTH, SAMPLE_RATE } from "../const";
import type { AudioBufferState } from "./useAudioProcessing";
import type { StreamingDecodeSegment } from "./useStreamingDecode";
import { measureToneSnr } from "../utils/cwAnalysis";
import { estimateWpmFromPairs, type TimedChar } from "../utils/morse";

const METER_INTERVAL_MS = 1500;
const METER_ANALYSIS_SECONDS = 3;
const WPM_MAX_AGE_MS = 45_000;
// lettere più recenti usate per il WPM (circa 2-3 nominativi)
const WPM_MAX_LETTERS = 30;
// estimateCwBinSnr (Pile-up) dà circa 5 dB sul solo rumore: si tolgono per mostrare S/N.
export const SNR_NOISE_FLOOR_DB = 5;

type UseSignalMeterParams = {
  enabled: boolean;
  audioBufferRef: MutableRefObject<AudioBufferState>;
  filterFreq: number;
  filterWidth: number;
  segments: StreamingDecodeSegment[];
};

export type SignalMeter = { snrDb: number | null; wpm: number | null };

export function useSignalMeter({
  enabled,
  audioBufferRef,
  filterFreq,
  filterWidth,
  segments,
}: UseSignalMeterParams): SignalMeter {
  const [snrDb, setSnrDb] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setSnrDb(null);
      return;
    }
    const samplesNeeded = Math.round(METER_ANALYSIS_SECONDS * SAMPLE_RATE);
    const range = Math.max(filterWidth / 2, 25);
    const id = window.setInterval(() => {
      const samples = audioBufferRef.current.samples;
      if (samples.length < samplesNeeded / 2) return;
      const snr = measureToneSnr(
        samples.subarray(Math.max(0, samples.length - samplesNeeded)),
        filterFreq,
        range,
      );
      setSnrDb(snr == null ? null : Math.round(snr));
    }, METER_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [enabled, audioBufferRef, filterFreq, filterWidth]);

  // WPM (1.9.1): dalle lettere degli ultimi segmenti messe in fila, non da
  // ogni segmento da solo. Con la conferma più rapida molti segmenti sono una
  // parola corta ("CQ", "TU") e da soli non bastavano: il WPM restava "--".
  const wpm = useMemo(() => {
    if (!enabled) return null;
    const now = performance.now();
    const chars: TimedChar[] = [];
    for (const s of segments) {
      if (now - s.at >= WPM_MAX_AGE_MS || !s.en?.characterSpans.length) continue;
      const offset = s.startSample / OUTPUT_HOP_LENGTH;
      // tra due segmenti c'è sempre la pausa tra parole su cui sono stati tagliati
      if (chars.length > 0) chars.push({ char: " ", startFrame: offset });
      for (const span of s.en.characterSpans) {
        chars.push({ char: span.char, startFrame: offset + span.startFrame });
      }
    }
    let letters = 0;
    let first = chars.length;
    while (first > 0 && letters < WPM_MAX_LETTERS) {
      first -= 1;
      if (chars[first].char !== " ") letters += 1;
    }
    const value = estimateWpmFromPairs(chars.slice(first));
    return value == null ? null : Math.round(value);
  }, [enabled, segments]);

  return { snrDb, wpm };
}
