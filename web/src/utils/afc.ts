// Automatic frequency control (IU6CWS): keeps the decoder passband centred on
// the CW signal so a narrow filter can be used without manual tuning.
//
// - Before any signal is locked (start, or after a manual click), it looks for
//   the strongest CW signal in the whole decodable band and jumps to it.
// - Once locked it only follows the signal near the current passband, so it
//   does not jump to adjacent QRM while the station pauses.
// - After a long time without any signal near the passband it unlocks and
//   searches the whole band again.

import { DECODABLE_MAX_FREQ_HZ, DECODABLE_MIN_FREQ_HZ } from "../const";

export const AFC_INTERVAL_MS = 1500;
export const AFC_ANALYSIS_SECONDS = 3;
const ACQUIRE_SNR_DB = 12;
const TRACK_SNR_DB = 9;
const MIN_TRACK_RANGE_HZ = 75;
const MIN_STEP_HZ = 4;
const SMOOTHING = 0.6;
const UNLOCK_AFTER_MS = 60_000;
// Keep the passband away from the edges of the band the model can read.
const EDGE_MARGIN_HZ = 40;

export type AfcState = {
  locked: boolean;
  lastSeenAt: number;
};

export const initialAfcState = (): AfcState => ({ locked: false, lastSeenAt: 0 });

type Snr = { frequencies: number[]; snrDb: ArrayLike<number> };

function peakIn(snr: Snr, lo: number, hi: number): { freq: number; snrDb: number } | null {
  let best = -1;
  for (let i = 0; i < snr.frequencies.length; i++) {
    const f = snr.frequencies[i];
    if (f < lo || f > hi) continue;
    if (best < 0 || snr.snrDb[i] > snr.snrDb[best]) best = i;
  }
  if (best < 0) return null;
  // Parabolic interpolation between neighbouring bins for sub-bin accuracy.
  let freq = snr.frequencies[best];
  if (best > 0 && best < snr.frequencies.length - 1) {
    const a = snr.snrDb[best - 1], b = snr.snrDb[best], c = snr.snrDb[best + 1];
    const den = a - 2 * b + c;
    if (den < 0) {
      const delta = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den));
      freq += delta * (snr.frequencies[best + 1] - snr.frequencies[best]);
    }
  }
  return { freq, snrDb: snr.snrDb[best] };
}

const clampFreq = (f: number) =>
  Math.min(DECODABLE_MAX_FREQ_HZ - EDGE_MARGIN_HZ, Math.max(DECODABLE_MIN_FREQ_HZ + EDGE_MARGIN_HZ, f));

/** Returns the new passband centre (or null to leave it) and the next state. */
export function afcStep(
  snr: Snr,
  currentFreq: number,
  filterWidth: number,
  state: AfcState,
  now: number,
): { freq: number | null; state: AfcState } {
  if (state.locked) {
    const range = Math.max(filterWidth / 2, MIN_TRACK_RANGE_HZ);
    const p = peakIn(snr, currentFreq - range, currentFreq + range);
    if (p && p.snrDb >= TRACK_SNR_DB) {
      const next = { locked: true, lastSeenAt: now };
      const diff = p.freq - currentFreq;
      if (Math.abs(diff) < MIN_STEP_HZ) return { freq: null, state: next };
      return { freq: Math.round(clampFreq(currentFreq + SMOOTHING * diff)), state: next };
    }
    if (now - state.lastSeenAt > UNLOCK_AFTER_MS) {
      return { freq: null, state: { locked: false, lastSeenAt: state.lastSeenAt } };
    }
    return { freq: null, state };
  }

  const p = peakIn(snr, DECODABLE_MIN_FREQ_HZ, DECODABLE_MAX_FREQ_HZ);
  if (p && p.snrDb >= ACQUIRE_SNR_DB) {
    return { freq: Math.round(clampFreq(p.freq)), state: { locked: true, lastSeenAt: now } };
  }
  return { freq: null, state };
}
