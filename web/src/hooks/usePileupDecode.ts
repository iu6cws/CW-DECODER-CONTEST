import { useEffect, useState, useRef, type MutableRefObject } from "react";
import { PILEUP_TEXT_HOLD_MS, SAMPLE_RATE } from "../const";
import { loadModel, runPileupInference } from "../utils/inference";
import type { InferenceBackend } from "../utils/inferenceProtocol";
import { waitForNextAudioChunk } from "../useDecode";
import type { AudioBufferState } from "./useAudioProcessing";
import type { PileupTrack } from "../utils/pileupCandidates";

type UsePileupDecodeParams = {
  stream: MediaStream | null;
  backend: InferenceBackend;
  audioBufferRef: MutableRefObject<AudioBufferState>;
  tracksRef: MutableRefObject<PileupTrack[]>;
  enabled: boolean;
  decodeWindowSeconds: number;
  /** 2.0.0: modello del pile-up e banda per ogni stazione (solo "standard"). */
  variant?: "narrow" | "standard";
  filterWidth?: number;
  /** Cambia quando cambia il modello scelto (originale/contest): si ricarica. */
  modelChoice?: string;
  /** AFC nel pile-up: affina la frequenza di ogni stazione prima di decodificare. */
  afc?: boolean;
};

/**
 * Potenza media di un tono (Goertzel con finestra di Hann) su blocchi di
 * 1024 campioni: lobo largo circa ±19 Hz, adatto a trovare il picco fra 3 punti.
 */
const FRAME = 1024;
const HANN = Float32Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));
function tonePower(x: Float32Array, start: number, hz: number): number {
  const w = (2 * Math.PI * hz) / SAMPLE_RATE;
  const coeff = 2 * Math.cos(w);
  let total = 0;
  for (let f = start; f + FRAME <= x.length; f += FRAME) {
    let s1 = 0, s2 = 0;
    for (let i = 0; i < FRAME; i++) {
      const s0 = x[f + i] * HANN[i] + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    total += s1 * s1 + s2 * s2 - coeff * s1 * s2;
  }
  return total;
}

/**
 * AFC del pile-up (2.0.0): centra ogni stazione sul suo picco (entro ±12 Hz),
 * con l'interpolazione fra tre punti. Le tracce arrivano a passi di una "bin".
 */
export function refineTracks<T extends { frequency: number }>(samples: Float32Array, tracks: T[]): T[] {
  const n = Math.min(samples.length, SAMPLE_RATE * 3);
  if (n < SAMPLE_RATE) return tracks;
  const start = samples.length - n;
  const step = 8;
  return tracks.map((t) => {
    const f = t.frequency;
    const a = tonePower(samples, start, f - step);
    const b = tonePower(samples, start, f);
    const c = tonePower(samples, start, f + step);
    let delta = 0;
    if (b >= a && b >= c) {
      const den = a - 2 * b + c;
      if (den < 0) delta = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) * step;
    } else delta = a > c ? -step : step;
    const next = Math.round(f + Math.max(-12, Math.min(12, delta)));
    return next === f ? t : { ...t, frequency: next };
  });
}

export type PileupTiming = { endSample: number; bufferLength: number };

type UsePileupDecodeResult = {
  textMap: Record<number, string>;
  /** Dove sta nel tempo l'ultima decodifica: per la storia del testo (IU6CWS 1.7.0). */
  timing: PileupTiming | null;
  isDecoding: boolean;
  loaded: boolean;
  loadError: string | null;
};

export const usePileupDecode = ({
  stream,
  backend,
  audioBufferRef,
  tracksRef,
  enabled,
  variant = "narrow",
  filterWidth = 200,
  modelChoice = "",
  afc = false,
}: UsePileupDecodeParams): UsePileupDecodeResult => {
  const [textMap, setTextMap] = useState<Record<number, string>>({});
  const [timing, setTiming] = useState<PileupTiming | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [loadedSignature, setLoadedSignature] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const textMapRef = useRef(textMap);
  const lastNonEmptyAtRef = useRef<Record<number, number>>({});
  const modelSelectionSignature = `${backend}|${variant}|${variant === "standard" ? modelChoice : ""}`;
  const optsRef = useRef({ variant, filterWidth, afc });
  optsRef.current = { variant, filterWidth, afc };
  const loaded = loadedSignature === modelSelectionSignature;

  useEffect(() => {
    textMapRef.current = textMap;
  }, [textMap]);

  useEffect(() => {
    setLoadError(null);
  }, [backend]);

  useEffect(() => {
    if (!enabled || loaded) {
      return;
    }

    let cancelled = false;
    setLoadError(null);

    void loadModel("en", backend, variant)
      .then(() => {
        if (!cancelled) {
          setLoadedSignature(modelSelectionSignature);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Failed to load pileup inference model.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [backend, enabled, loaded, modelSelectionSignature, variant]);

  useEffect(() => {
    if (!stream || !loaded || !enabled) {
      setIsDecoding(false);
      return;
    }

    let cancelled = false;
    setIsDecoding(true);

    const decodeLoop = async () => {
      let lastAudioVersion = -1;

      while (!cancelled) {
        const audioVersion = audioBufferRef.current.version;
        if (audioVersion === lastAudioVersion) {
          await waitForNextAudioChunk(
            audioBufferRef,
            audioVersion,
            () => cancelled,
          );
          if (cancelled) return;
          continue;
        }
        lastAudioVersion = audioVersion;

        const tracks = tracksRef.current;
        if (tracks.length === 0) {
          if (Object.keys(textMapRef.current).length > 0) {
            setTextMap({});
            lastNonEmptyAtRef.current = {};
          }
          continue;
        }

        const decodeTiming = {
          endSample: audioBufferRef.current.totalSamples ?? 0,
          bufferLength: audioBufferRef.current.samples.length,
        };
        const samples = audioBufferRef.current.samples;
        const nextTexts = await runPileupInference(
          samples,
          optsRef.current.afc ? refineTracks(samples, tracks) : tracks,
          backend,
          optsRef.current.variant,
          optsRef.current.filterWidth,
        );
        if (cancelled) return;
        setTiming(decodeTiming);

        const updateTime = performance.now();
        setTextMap((prev) => {
          const next = { ...prev };
          const activeTrackIds = new Set(tracks.map((track) => track.id));

          for (const key of Object.keys(next)) {
            const trackId = Number(key);
            if (!activeTrackIds.has(trackId)) {
              delete next[trackId];
              delete lastNonEmptyAtRef.current[trackId];
            }
          }

          for (const track of tracks) {
            const text = nextTexts[track.id] ?? "";
            const hasNewText = text.trim().length > 0;
            const nextText = hasNewText
              ? text
              : prev[track.id] &&
                  updateTime - (lastNonEmptyAtRef.current[track.id] ?? 0) <
                    PILEUP_TEXT_HOLD_MS
                ? prev[track.id]
                : "";

            if (nextText) {
              next[track.id] = nextText;
              if (hasNewText) {
                lastNonEmptyAtRef.current[track.id] = updateTime;
              }
            } else {
              delete next[track.id];
              delete lastNonEmptyAtRef.current[track.id];
            }
          }

          return next;
        });
      }
    };

    void decodeLoop();

    return () => {
      cancelled = true;
      setIsDecoding(false);
      setTextMap({});
      lastNonEmptyAtRef.current = {};
    };
  }, [
    audioBufferRef,
    backend,
    enabled,
    loaded,
    stream,
    tracksRef,
  ]);

  return { textMap, timing, isDecoding, loaded, loadError };
};
