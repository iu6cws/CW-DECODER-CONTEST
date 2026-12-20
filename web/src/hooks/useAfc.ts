import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { DECODABLE_MAX_FREQ_HZ, DECODABLE_MIN_FREQ_HZ, SAMPLE_RATE } from "../const";
import type { AudioBufferState } from "./useAudioProcessing";
import { estimateCwBinSnr } from "../utils/spectrogramUtils";
import {
  AFC_ANALYSIS_SECONDS,
  AFC_INTERVAL_MS,
  afcStep,
  initialAfcState,
  type AfcState,
} from "../utils/afc";

type UseAfcParams = {
  enabled: boolean;
  audioBufferRef: MutableRefObject<AudioBufferState>;
  filterFreq: number;
  filterWidth: number;
  setFilterFreq: (freq: number) => void;
};

/**
 * Automatic frequency control for the normal decoder. `locked` is false
 * until a signal has been found; the caller then decodes the whole band.
 * `tuneManually` must be used for clicks on the waterfall: the clicked
 * frequency becomes the locked signal.
 */
export function useAfc({
  enabled,
  audioBufferRef,
  filterFreq,
  filterWidth,
  setFilterFreq,
}: UseAfcParams) {
  const stateRef = useRef<AfcState>(initialAfcState());
  const [locked, setLocked] = useState(false);
  const paramsRef = useRef({ filterFreq, filterWidth });
  paramsRef.current = { filterFreq, filterWidth };

  useEffect(() => {
    if (!enabled) {
      stateRef.current = initialAfcState();
      setLocked(false);
      return;
    }
    const analysisSamples = Math.round(AFC_ANALYSIS_SECONDS * SAMPLE_RATE);
    const id = window.setInterval(() => {
      const samples = audioBufferRef.current.samples;
      const segment = samples.subarray(Math.max(0, samples.length - analysisSamples));
      const snr = estimateCwBinSnr(segment, DECODABLE_MIN_FREQ_HZ, DECODABLE_MAX_FREQ_HZ);
      if (!snr) return;
      const { filterFreq: freq, filterWidth: width } = paramsRef.current;
      const result = afcStep(snr, freq, width, stateRef.current, performance.now());
      stateRef.current = result.state;
      setLocked(result.state.locked);
      if (result.freq !== null && result.freq !== freq) {
        setFilterFreq(result.freq);
      }
    }, AFC_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [enabled, audioBufferRef, setFilterFreq]);

  const tuneManually = useCallback(
    (freq: number) => {
      setFilterFreq(freq);
      if (enabled) {
        stateRef.current = { locked: true, lastSeenAt: performance.now() };
        setLocked(true);
      }
    },
    [enabled, setFilterFreq],
  );

  return { locked, tuneManually };
}
