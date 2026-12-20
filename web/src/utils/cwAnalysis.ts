// Analisi del segnale CW sull'audio (IU6CWS 1.8.0):
//   - S/N della stazione agganciata, misurato sull'audio della radio (prima
//     della riduzione rumore HamNoise, che azzera il fondo e gonfia il valore):
//     potenza del tono a tasto abbassato contro il rumore 80-300 Hz più in là.
//   - "impronta" di ogni pezzo di testo decodificato: tono, velocità, peso
//     linea/punto e livello. Quando cambia, ha cominciato a trasmettere
//     un'altra stazione e il testo va a capo con l'ora.
import { OUTPUT_HOP_LENGTH, SAMPLE_RATE } from "../const";

// ------------------------------------------------------------------ FFT
const FFT_N = 1024; // 9,4 Hz per bin a 9600 Hz
const HOP = 256;
const BIN_HZ = SAMPLE_RATE / FFT_N;
const hann = (() => {
  const w = new Float32Array(FFT_N);
  for (let i = 0; i < FFT_N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_N - 1));
  return w;
})();

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/** Potenza per bin [loBin, hiBin] in ogni fotogramma: powers[frame][bin - loBin]. */
function spectrogram(audio: Float32Array, loBin: number, hiBin: number): Float32Array[] {
  const frames: Float32Array[] = [];
  const re = new Float32Array(FFT_N), im = new Float32Array(FFT_N);
  for (let start = 0; start + FFT_N <= audio.length; start += HOP) {
    for (let i = 0; i < FFT_N; i++) {
      re[i] = audio[start + i] * hann[i];
      im[i] = 0;
    }
    fft(re, im);
    const p = new Float32Array(hiBin - loBin + 1);
    for (let b = loBin; b <= hiBin; b++) p[b - loBin] = re[b] * re[b] + im[b] * im[b];
    frames.push(p);
  }
  return frames;
}

const quantile = (values: ArrayLike<number>, q: number) => {
  const s = Array.from(values).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))] : NaN;
};
const median = (values: ArrayLike<number>) => quantile(values, 0.5);

/** Frequenza del segnale più forte fra lo e hi (Hz), con interpolazione parabolica. */
function peakFrequency(frames: Float32Array[], loBin: number, fromHz: number, toHz: number) {
  if (!frames.length) return null;
  const width = frames[0].length;
  const avg = new Float32Array(width);
  for (const f of frames) for (let i = 0; i < width; i++) avg[i] += f[i];
  const a = Math.max(1, Math.round(fromHz / BIN_HZ) - loBin);
  const b = Math.min(width - 2, Math.round(toHz / BIN_HZ) - loBin);
  let bi = -1, bv = -Infinity;
  for (let i = a; i <= b; i++) if (avg[i] > bv) [bv, bi] = [avg[i], i];
  if (bi < 0) return null;
  const l = Math.log(avg[bi - 1] + 1e-20), c = Math.log(avg[bi] + 1e-20), r = Math.log(avg[bi + 1] + 1e-20);
  const den = l - 2 * c + r;
  const off = den < 0 ? (0.5 * (l - r)) / den : 0;
  return { hz: (bi + loBin + off) * BIN_HZ, bin: bi };
}

// ------------------------------------------------------------- S/N
/**
 * S/N in dB del segnale vicino a `centerHz` (entro ±`rangeHz`): potenza del
 * tono a tasto abbassato (90° percentile nel tempo) contro la mediana del
 * rumore fra 80 e 300 Hz di distanza, nella stessa larghezza di bin.
 */
export function measureToneSnr(audio: Float32Array, centerHz: number, rangeHz: number): number | null {
  // sul solo rumore il 90° percentile sta circa 5 dB sopra la mediana: si toglie
  const raw = toneSnrRaw(audio, centerHz, rangeHz);
  return raw == null ? null : Math.max(0, raw - NOISE_ONLY_DB);
}
const NOISE_ONLY_DB = 5;

function toneSnrRaw(audio: Float32Array, centerHz: number, rangeHz: number): number | null {
  const lo = Math.max(1, Math.floor((centerHz - rangeHz - 320) / BIN_HZ));
  const hi = Math.min(FFT_N / 2 - 1, Math.ceil((centerHz + rangeHz + 320) / BIN_HZ));
  const frames = spectrogram(audio, lo, hi);
  if (frames.length < 8) return null;
  const peak = peakFrequency(frames, lo, centerHz - rangeHz, centerHz + rangeHz);
  if (!peak) return null;
  const on = quantile(
    frames.map((f) => f[peak.bin]),
    0.9,
  );
  const noise: number[] = [];
  for (let b = 0; b < frames[0].length; b++) {
    const off = Math.abs((b + lo) * BIN_HZ - peak.hz);
    if (off < 80 || off > 300) continue;
    for (const f of frames) noise.push(f[b]);
  }
  if (noise.length < 16) return null;
  const n = median(noise);
  if (!(n > 0) || !(on > 0)) return null;
  return 10 * Math.log10(on / n);
}

// ------------------------------------------------- impronta di un segmento
export type SegmentStats = {
  /** tono in Hz */
  toneHz: number;
  /** durata del punto in ms (velocità = 1200 / ditMs) */
  ditMs: number | null;
  /** rapporto linea/punto */
  weight: number | null;
  /** livello mediano a tasto abbassato, dB */
  levelDb: number;
  /** quanti elementi (punti e linee) misurati */
  marks: number;
  /** quanto il tono sta sopra il rumore vicino nello spettro medio, dB */
  signalDb: number;
};

const BLOCK = 24; // 2,5 ms
const MIN_MARK_MS = 15;
const MIN_SIGNAL_DB = 8;

/** Tono, velocità, peso e livello del CW in un pezzo di audio. */
export function analyzeSegment(
  audio: Float32Array,
  centerHz: number | null,
  widthHz: number,
): SegmentStats | null {
  if (audio.length < SAMPLE_RATE / 2) return null;
  const from = centerHz == null ? 400 : centerHz - Math.max(widthHz / 2, 30);
  const to = centerHz == null ? 1200 : centerHz + Math.max(widthHz / 2, 30);
  const lo = Math.max(1, Math.floor((from - 320) / BIN_HZ));
  const hi = Math.min(FFT_N / 2 - 1, Math.ceil((to + 320) / BIN_HZ));
  const frames = spectrogram(audio, lo, hi);
  const peak = peakFrequency(frames, lo, from, to);
  if (!peak) return null;
  // c'è davvero un segnale? spettro medio sul tono contro il rumore vicino
  const avgAt = (b: number) => frames.reduce((sum, f) => sum + f[b], 0) / frames.length;
  const near: number[] = [];
  for (let b = 0; b < frames[0].length; b++) {
    const off = Math.abs((b + lo) * BIN_HZ - peak.hz);
    if (off >= 80 && off <= 300) near.push(avgAt(b));
  }
  if (near.length < 4) return null;
  const signalDb = 10 * Math.log10(avgAt(peak.bin) / (median(near) + 1e-20));
  if (signalDb < MIN_SIGNAL_DB) return null;

  // inviluppo: mescolatore sul tono, passa basso (3 poli, 40 Hz), blocchi da 2,5 ms
  const w = (2 * Math.PI * peak.hz) / SAMPLE_RATE;
  const a = 1 - Math.exp((-2 * Math.PI * 40) / SAMPLE_RATE);
  let i1 = 0, i2 = 0, i3 = 0, q1 = 0, q2 = 0, q3 = 0;
  const env: number[] = [];
  for (let n = 0; n < audio.length; n++) {
    const s = audio[n];
    i1 += (s * Math.cos(w * n) - i1) * a;
    q1 += (-s * Math.sin(w * n) - q1) * a;
    i2 += (i1 - i2) * a;
    q2 += (q1 - q2) * a;
    i3 += (i2 - i3) * a;
    q3 += (q2 - q3) * a;
    if (n % BLOCK === BLOCK - 1) env.push(Math.hypot(i3, q3));
  }
  // soglia a metà dell'ampiezza (non dei dB: in dB i segni sembrano più lunghi)
  const floor = quantile(env, 0.2);
  const top = quantile(env, 0.97);
  if (!(top > floor * 2)) return null;
  const thrUp = floor + (top - floor) * 0.55;
  const thrDown = floor + (top - floor) * 0.45;

  const blockMs = (BLOCK / SAMPLE_RATE) * 1000;
  const marks: number[] = [];
  const levels: number[] = [];
  let on = false, start = 0;
  env.forEach((v, k) => {
    if (!on && v > thrUp) {
      on = true;
      start = k;
    } else if (on && v < thrDown) {
      on = false;
      const ms = (k - start) * blockMs;
      if (ms >= MIN_MARK_MS && start > 0) {
        marks.push(ms);
        levels.push(20 * Math.log10(median(env.slice(start, k)) + 1e-12));
      }
    }
  });
  if (marks.length < 4) return null;

  // punti e linee: due gruppi sul logaritmo della durata
  const logs = marks.map(Math.log).sort((x, y) => x - y);
  let c1 = quantile(logs, 0.1), c2 = quantile(logs, 0.9);
  for (let it = 0; it < 10; it++) {
    const t = (c1 + c2) / 2;
    const s1 = logs.filter((v) => v < t), s2 = logs.filter((v) => v >= t);
    if (!s1.length || !s2.length) break;
    c1 = s1.reduce((p, v) => p + v, 0) / s1.length;
    c2 = s2.reduce((p, v) => p + v, 0) / s2.length;
  }
  let ditMs: number | null = null, weight: number | null = null;
  if (c2 - c1 >= Math.log(1.8)) {
    const t = Math.exp((c1 + c2) / 2);
    const dit = median(marks.filter((m) => m < t));
    const dah = median(marks.filter((m) => m >= t));
    // oltre 60 WPM è rumore, non CW
    if (dit >= 20) {
      ditMs = dit;
      weight = dah / dit;
    }
  }
  return { toneHz: peak.hz, ditMs, weight, levelDb: median(levels), marks: marks.length, signalDb };
}

// ------------------------------------------------------------ a capo
export type LineStartReason = "first" | "station" | "pause" | "retune";

type SegmentLike = {
  id: number;
  stats?: SegmentStats | null;
  startSample?: number;
  wallTime?: number;
  filterFreq: number | null;
  filterWidth: number;
  en: { characterSpans: { startFrame: number; endFrame: number; char: string }[] } | null;
};

const PAUSE_SAMPLES = 8 * SAMPLE_RATE;
const PAUSE_WALL_MS = 20_000;
const MIN_MARKS = 6;
const TIMING_MIN_DB = 14;
const STATION_MIN_DB = 12;
const MIN_LINE_CHARS = 8;

/** Quanto un segmento è diverso dal riferimento: motivo del cambio stazione, se c'è. */
export function stationChange(ref: SegmentStats, cur: SegmentStats): string | null {
  const df = Math.abs(cur.toneHz - ref.toneHz);
  // con segnali deboli il rumore spezza punti e linee: velocità e peso non sono affidabili
  const timingOk = ref.signalDb >= TIMING_MIN_DB && cur.signalDb >= TIMING_MIN_DB;
  const sp = timingOk && ref.ditMs && cur.ditMs ? Math.abs(Math.log(cur.ditMs / ref.ditMs)) : 0;
  const wt = timingOk && ref.weight && cur.weight ? Math.abs(Math.log(cur.weight / ref.weight)) : 0;
  const dl = Math.abs(cur.levelDb - ref.levelDb);
  const strong: string[] = [];
  if (df >= 15) strong.push(`Δ ${Math.round(df)} Hz`);
  if (sp >= Math.log(1.25)) strong.push(`WPM ×${Math.exp(sp).toFixed(2)}`);
  if (wt >= Math.log(1.35)) strong.push(`dah/dit ×${Math.exp(wt).toFixed(2)}`);
  if (strong.length) return strong.join(", ");
  // indizi deboli: valgono solo insieme (il livello da solo è QSB)
  const weak = [
    df >= 8 && `Δ ${Math.round(df)} Hz`,
    sp >= Math.log(1.12) && `WPM ×${Math.exp(sp).toFixed(2)}`,
    wt >= Math.log(1.18) && `dah/dit ×${Math.exp(wt).toFixed(2)}`,
    dl >= 8 && `${Math.round(dl)} dB`,
  ].filter(Boolean);
  return weak.length >= 2 ? weak.join(" + ") : null;
}

/** Segmenti che cominciano una riga nuova, con il motivo. */
export function lineStarts(segments: SegmentLike[]): Map<number, { reason: LineStartReason; detail?: string }> {
  const out = new Map<number, { reason: LineStartReason; detail?: string }>();
  let ref: SegmentStats | null = null;
  let prev: SegmentLike | null = null;
  let lineChars = 0;
  for (const s of segments) {
    const spans = s.en?.characterSpans ?? [];
    if (!spans.length) continue;
    let start: { reason: LineStartReason; detail?: string } | null = null;
    if (!prev) start = { reason: "first" };
    else {
      const prevSpans = prev.en?.characterSpans ?? [];
      const prevEnd = (prev.startSample ?? 0) + (prevSpans[prevSpans.length - 1]?.endFrame ?? 0) * OUTPUT_HOP_LENGTH;
      const curStart = (s.startSample ?? 0) + spans[0].startFrame * OUTPUT_HOP_LENGTH;
      const pause =
        (s.startSample != null && prev.startSample != null && curStart - prevEnd >= PAUSE_SAMPLES) ||
        (s.wallTime != null && prev.wallTime != null && s.wallTime - prev.wallTime >= PAUSE_WALL_MS);
      const retune =
        s.filterFreq != null &&
        prev.filterFreq != null &&
        Math.abs(s.filterFreq - prev.filterFreq) > Math.max(prev.filterWidth / 2, 50);
      if (retune) start = { reason: "retune" };
      else if (
        s.stats &&
        ref &&
        s.stats.marks >= MIN_MARKS &&
        // segnali deboli: tono e tempi ballano col rumore e il picco salta
        // sulle stazioni vicine nella banda; niente righe nuove per questo
        s.stats.signalDb >= STATION_MIN_DB &&
        ref.signalDb >= STATION_MIN_DB &&
        // una riga di una parola sola non si chiude subito: si aspetta di più
        lineChars >= MIN_LINE_CHARS
      ) {
        const why = stationChange(ref, s.stats);
        if (why) start = { reason: "station", detail: why };
      }
      if (!start && pause) start = { reason: "pause" };
    }
    if (start) {
      out.set(s.id, start);
      lineChars = 0;
    }
    lineChars += spans.filter((c) => c.char !== " ").length;
    if (start?.reason === "retune" || start?.reason === "station") ref = null;
    if (s.stats && s.stats.marks >= MIN_MARKS) ref = ref ? blend(ref, s.stats) : s.stats;
    prev = s;
  }
  return out;
}

/** Riferimento della stazione che sta trasmettendo: media pesata sugli ultimi segmenti. */
function blend(a: SegmentStats, b: SegmentStats): SegmentStats {
  const k = 0.4;
  const mix = (x: number | null, y: number | null) => (x == null ? y : y == null ? x : x + (y - x) * k);
  return {
    toneHz: a.toneHz + (b.toneHz - a.toneHz) * k,
    ditMs: mix(a.ditMs, b.ditMs),
    weight: mix(a.weight, b.weight),
    levelDb: a.levelDb + (b.levelDb - a.levelDb) * k,
    marks: b.marks,
    signalDb: b.signalDb,
  };
}

/** Ora UTC breve, come nel registro di stazione: 11:07z */
export const utcLabel = (ms: number) => `${new Date(ms).toISOString().slice(11, 16)}z`;

// ------------------------------------------------- Pile-up: copie della stessa stazione
/** Ampiezza del tono a `hz` in blocchi da 10 ms (mescolatore + passa basso). */
export function toneEnvelope(audio: Float32Array, hz: number, blockSamples = 96): Float32Array {
  const w = (2 * Math.PI * hz) / SAMPLE_RATE;
  const a = 1 - Math.exp((-2 * Math.PI * 40) / SAMPLE_RATE);
  let i1 = 0, i2 = 0, q1 = 0, q2 = 0;
  // oscillatore ricorsivo: niente sin/cos per ogni campione
  let c = 1, s = 0;
  const cw = Math.cos(w), sw = Math.sin(w);
  const out = new Float32Array(Math.floor(audio.length / blockSamples));
  for (let n = 0; n < out.length * blockSamples; n++) {
    const x = audio[n];
    i1 += (x * c - i1) * a;
    q1 += (-x * s - q1) * a;
    i2 += (i1 - i2) * a;
    q2 += (q1 - q2) * a;
    const nc = c * cw - s * sw;
    s = c * sw + s * cw;
    c = nc;
    if ((n & 1023) === 0) {
      const g = 1 / Math.hypot(c, s);
      c *= g;
      s *= g;
    }
    if (n % blockSamples === blockSamples - 1) out[(n / blockSamples) | 0] = Math.hypot(i2, q2);
  }
  return out;
}

function correlation(x: Float32Array, y: Float32Array): number {
  const n = Math.min(x.length, y.length);
  if (n < 10) return 0;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i];
    my += y[i];
  }
  mx /= n;
  my /= n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

/** Correlazione minima della manipolazione perché due tracce siano la stessa stazione. */
const ECHO_CORRELATION = 0.75;
/** La copia è molto più debole dell'originale (dB di ampiezza media). */
const ECHO_WEAKER_DB = 10;

/**
 * Tracce del Pile-up che sono solo la copia di un'altra (armonica, immagine,
 * distorsione della catena audio): stessa manipolazione nel tempo dell'altra
 * traccia, ma molto più debole. Restituisce gli id da nascondere.
 */
export function findEchoTracks(
  tracks: { id: number; frequency: number }[],
  audio: Float32Array,
): Set<number> {
  const echoes = new Set<number>();
  if (tracks.length < 2 || audio.length < SAMPLE_RATE * 2) return echoes;
  const env = tracks.map((t) => toneEnvelope(audio, t.frequency));
  const mean = env.map((e) => e.reduce((p, v) => p + v, 0) / Math.max(1, e.length));
  for (let i = 0; i < tracks.length; i++) {
    for (let j = 0; j < tracks.length; j++) {
      if (i === j || echoes.has(tracks[j].id)) continue;
      // i è la copia di j?
      const weaker = 20 * Math.log10((mean[j] + 1e-12) / (mean[i] + 1e-12));
      if (weaker < ECHO_WEAKER_DB) continue;
      if (correlation(env[i], env[j]) >= ECHO_CORRELATION) {
        echoes.add(tracks[i].id);
        break;
      }
    }
  }
  return echoes;
}
