import { useEffect, useRef } from "react";
import { MIN_FREQ_HZ, MAX_FREQ_HZ } from "../const";
import { buildColorLUT, type WaterfallScheme } from "../utils/colorUtils";

const BACKGROUND_RENDER_INTERVAL_MS = 1000 / 30;

// Cascata nitida (IU6CWS 1.8.0): punti e linee sottili e puliti.
// Per ogni colonna si cercano i picchi dello spettro (i toni CW) e si
// disegna solo una riga sottile alla loro frequenza esatta (interpolata),
// invece di tutta la campana larga 60-80 Hz con l'alone verde.
// - Fondo di rumore della colonna tolto: sfondo pulito.
// - Per ogni frequenza si ricorda il livello del tasto abbassato: si disegna
//   solo sopra metà ampiezza (-6 dB), così fra punto e punto resta il buio.
// - Un picco che compare in una sola colonna (rumore, clic del tasto) non
//   si disegna: niente puntini e trattini verticali sparsi.
// Provato sul simulatore: due stazioni a 60 Hz restano separate.
const FFT_SIZE = 2 ** 12;
/** dB sopra il fondo sotto i quali non si disegna nulla (rumore) */
const SHARP_GATE_DB = 12;
/** sotto il livello del tasto abbassato di quanti dB si spegne */
const SHARP_HALF_DB = 6;
/** il livello ricordato scende di tanti dB al secondo (QSB, fine trasmissione) */
const SHARP_HOLD_DECAY_DB_S = 8;
/**
 * Luminosità come nella cascata classica (-70 dB nero, -30 dB pieno): senza
 * segnale, soprattutto dopo HamNoise, i residui di rumore molto bassi restano
 * quasi invisibili come nella classica, e le stazioni vere hanno la stessa
 * luce che nella classica.
 */
const CLASSIC_MIN_DB = -70;
const CLASSIC_MAX_DB = -30;
/** quanto si segue la nuova posizione del picco (meno = riga più dritta) */
const SHARP_POS_SMOOTH = 0.2;
/** profilo verticale della riga: 5 pixel */
const SHARP_PROFILE = [0.3, 0.75, 1, 0.75, 0.3];
/** colonne più lunghe di così (finestre lunghe) non chiedono il picco anche prima */
const PERSIST_MAX_COLUMN_S = 0.025;

type UseSpectrogramRendererParams = {
  stream: MediaStream;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  decodeWindowSeconds: number;
  minFreqHz?: number;
  maxFreqHz?: number;
  brightness?: number;
  maxDevicePixelRatio?: number;
  /** Righe sottili e sfondo pulito (1.8.0). */
  sharp?: boolean;
  /** Schema di colori (1.9.0). */
  scheme?: WaterfallScheme;
};

export const useSpectrogramRenderer = ({
  stream,
  canvasRef,
  decodeWindowSeconds,
  minFreqHz = MIN_FREQ_HZ,
  maxFreqHz = MAX_FREQ_HZ,
  brightness = 1,
  maxDevicePixelRatio,
  sharp = true,
  scheme = "classic",
}: UseSpectrogramRendererParams) => {
  const rafRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const nodesRef = useRef<{
    audioCtx: AudioContext;
    source: MediaStreamAudioSourceNode;
    analyser: AnalyserNode;
  } | null>(null);

  const renderStateRef = useRef({
    lastTime: performance.now(),
    pixelAccumulator: 0,
  });
  const decodeWindowSecondsRef = useRef(decodeWindowSeconds);
  const freqRangeRef = useRef({ minFreqHz, maxFreqHz });
  const brightnessRef = useRef(brightness);
  const maxDevicePixelRatioRef = useRef(maxDevicePixelRatio);
  const sharpRef = useRef(sharp);
  const colorLutRef = useRef(buildColorLUT(brightness, scheme));
  const renderResourcesRef = useRef<{
    rowToBin: Uint16Array | null;
    rowToBinHeight: number;
    rowToBinMinFreqHz: number;
    rowToBinMaxFreqHz: number;
    rowToBinNyquist: number;
    columnCanvas: HTMLCanvasElement | null;
    columnCtx: CanvasRenderingContext2D | null;
    columnImageData: ImageData | null;
  }>({
    rowToBin: null,
    rowToBinHeight: 0,
    rowToBinMinFreqHz: minFreqHz,
    rowToBinMaxFreqHz: maxFreqHz,
    rowToBinNyquist: 0,
    columnCanvas: null,
    columnCtx: null,
    columnImageData: null,
  });

  useEffect(() => {
    decodeWindowSecondsRef.current = decodeWindowSeconds;
    renderStateRef.current.lastTime = performance.now();
    renderStateRef.current.pixelAccumulator = 0;

    const canvas = canvasRef.current;
    const ctx2d = canvas?.getContext("2d", { alpha: false });
    if (canvas && ctx2d) {
      { const [r0, g0, b0] = colorLutRef.current[0]; ctx2d.fillStyle = `rgb(${r0}, ${g0}, ${b0})`; }
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    }
  }, [canvasRef, decodeWindowSeconds]);

  useEffect(() => {
    freqRangeRef.current = { minFreqHz, maxFreqHz };
  }, [minFreqHz, maxFreqHz]);

  useEffect(() => {
    brightnessRef.current = brightness;
    colorLutRef.current = buildColorLUT(brightness, scheme);
  }, [brightness, scheme]);

  useEffect(() => {
    maxDevicePixelRatioRef.current = maxDevicePixelRatio;
  }, [maxDevicePixelRatio]);

  useEffect(() => {
    sharpRef.current = sharp;
  }, [sharp]);

  useEffect(() => {
    if (nodesRef.current) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const audioCtx: AudioContext = new AudioContext();
    const source = audioCtx.createMediaStreamSource(stream);

    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    analyser.smoothingTimeConstant = 0;
    analyser.minDecibels = CLASSIC_MIN_DB;
    analyser.maxDecibels = CLASSIC_MAX_DB;
    source.connect(analyser);

    nodesRef.current = { audioCtx, source, analyser };

    const freqBins = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(freqBins);
    const floatArray = new Float32Array(freqBins);
    const holdDb = new Float32Array(freqBins).fill(-200);
    const peakSeen = new Uint8Array(freqBins);
    const peakPos = new Float32Array(freqBins).fill(NaN);
    let rowLevels = new Uint8Array(0);
    const floorScratch: number[] = [];
    const ctx2d = canvas.getContext("2d", { alpha: false });
    if (!ctx2d) {
      return;
    }
    ctx2d.imageSmoothingEnabled = false;

    renderStateRef.current.lastTime = performance.now();
    renderStateRef.current.pixelAccumulator = 0;

    const cancelScheduledRender = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    const scheduleNextRender = (callback: () => void) => {
      let fired = false;

      const run = () => {
        if (fired) return;
        fired = true;
        cancelScheduledRender();
        callback();
      };

      rafRef.current = requestAnimationFrame(run);
      timeoutRef.current = window.setTimeout(
        run,
        BACKGROUND_RENDER_INTERVAL_MS,
      );
    };

    const invalidateRenderResources = () => {
      renderResourcesRef.current.rowToBin = null;
      renderResourcesRef.current.columnCanvas = null;
      renderResourcesRef.current.columnCtx = null;
      renderResourcesRef.current.columnImageData = null;
    };

    const ensureRowToBin = (
      canvasHeight: number,
      nyquist: number,
    ): Uint16Array => {
      const resources = renderResourcesRef.current;
      const { minFreqHz: minF, maxFreqHz: maxF } = freqRangeRef.current;

      if (
        resources.rowToBin &&
        resources.rowToBinHeight === canvasHeight &&
        resources.rowToBinMinFreqHz === minF &&
        resources.rowToBinMaxFreqHz === maxF &&
        resources.rowToBinNyquist === nyquist
      ) {
        return resources.rowToBin;
      }

      const minBin = Math.floor((minF / nyquist) * (freqBins - 1));
      const maxBin = Math.min(
        freqBins - 1,
        Math.floor((Math.min(maxF, nyquist) / nyquist) * (freqBins - 1)),
      );
      const binRange = Math.max(0, maxBin - minBin);
      const rowToBin = new Uint16Array(canvasHeight);

      for (let y = 0; y < canvasHeight; y++) {
        const invY = canvasHeight - 1 - y;
        rowToBin[y] =
          minBin +
          Math.floor((invY / Math.max(1, canvasHeight - 1)) * binRange);
      }

      resources.rowToBin = rowToBin;
      resources.rowToBinHeight = canvasHeight;
      resources.rowToBinMinFreqHz = minF;
      resources.rowToBinMaxFreqHz = maxF;
      resources.rowToBinNyquist = nyquist;

      return rowToBin;
    };

    const ensureColumnImageData = (canvasHeight: number): ImageData | null => {
      const resources = renderResourcesRef.current;

      if (
        resources.columnCanvas &&
        resources.columnCtx &&
        resources.columnImageData &&
        resources.columnCanvas.height === canvasHeight
      ) {
        return resources.columnImageData;
      }

      const columnCanvas = document.createElement("canvas");
      columnCanvas.width = 1;
      columnCanvas.height = canvasHeight;

      const columnCtx = columnCanvas.getContext("2d", { alpha: false });
      if (!columnCtx) {
        return null;
      }

      columnCtx.imageSmoothingEnabled = false;
      resources.columnCanvas = columnCanvas;
      resources.columnCtx = columnCtx;
      resources.columnImageData = columnCtx.createImageData(1, canvasHeight);

      return resources.columnImageData;
    };

    const render = async () => {
      const currentCanvas = canvasRef.current;
      const currentNodes = nodesRef.current;
      if (!currentCanvas || !currentNodes) return;

      const { audioCtx, analyser } = currentNodes;

      const now = performance.now();
      const dt = (now - renderStateRef.current.lastTime) / 1000;
      renderStateRef.current.lastTime = now;

      const durationSeconds = decodeWindowSecondsRef.current;
      const pxPerSec = currentCanvas.width / durationSeconds;
      renderStateRef.current.pixelAccumulator += dt * pxPerSec;

      let step = Math.floor(renderStateRef.current.pixelAccumulator);
      if (step <= 0) {
        scheduleNextRender(() => void render());
        return;
      }
      renderStateRef.current.pixelAccumulator -= step;
      if (step > currentCanvas.width) step = currentCanvas.width;

      const sharpNow = sharpRef.current;
      if (sharpNow) analyser.getFloatFrequencyData(floatArray);
      else analyser.getByteFrequencyData(dataArray);

      if (step < currentCanvas.width) {
        ctx2d.drawImage(
          currentCanvas,
          step,
          0,
          currentCanvas.width - step,
          currentCanvas.height,
          0,
          0,
          currentCanvas.width - step,
          currentCanvas.height,
        );
      }

      const nyquist = audioCtx.sampleRate / 2;
      const rowToBin = ensureRowToBin(currentCanvas.height, nyquist);
      const columnImageData = ensureColumnImageData(currentCanvas.height);
      const columnCanvas = renderResourcesRef.current.columnCanvas;
      const columnCtx = renderResourcesRef.current.columnCtx;
      if (!columnImageData || !columnCanvas || !columnCtx) {
        scheduleNextRender(() => void render());
        return;
      }

      if (sharpNow) {
        if (rowLevels.length !== currentCanvas.height) {
          rowLevels = new Uint8Array(currentCanvas.height);
        }
        drawSharpColumn(
          floatArray,
          rowToBin[rowToBin.length - 1],
          rowToBin[0],
          rowLevels,
          holdDb,
          dt,
          floorScratch,
          peakSeen,
          peakPos,
        );
      }
      const buf = columnImageData.data;
      const colorLUT = colorLutRef.current;
      for (let y = 0; y < currentCanvas.height; y++) {
        const v = sharpNow ? rowLevels[y] : dataArray[rowToBin[y]];
        const [r, g, b] = colorLUT[v];
        const p = y * 4;
        buf[p] = r;
        buf[p + 1] = g;
        buf[p + 2] = b;
        buf[p + 3] = 255;
      }

      columnCtx.putImageData(columnImageData, 0, 0);
      ctx2d.drawImage(
        columnCanvas,
        currentCanvas.width - step,
        0,
        step,
        currentCanvas.height,
      );

      scheduleNextRender(() => void render());
    };

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || !entries.length) return;
      const { width, height } = entries[0].contentRect;
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        Math.max(1, maxDevicePixelRatioRef.current ?? Number.POSITIVE_INFINITY),
      );
      const nextWidth = Math.max(1, Math.round(width * dpr));
      const nextHeight = Math.max(1, Math.round(height * dpr));

      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        // Keep the picture when the window or the settings panel changes size:
        // the canvas always spans the same time window, so stretching the old
        // image keeps it aligned with the decoded text (IU6CWS).
        // A height change means a different frequency range (Normal ↔ Pile-up):
        // the old picture no longer matches, so start from the waterfall
        // background colour instead of black.
        let previous: HTMLCanvasElement | null = null;
        if (canvas.width > 1 && canvas.height === nextHeight) {
          previous = document.createElement("canvas");
          previous.width = canvas.width;
          previous.height = canvas.height;
          previous.getContext("2d")?.drawImage(canvas, 0, 0);
        }
        canvas.width = nextWidth;
        canvas.height = nextHeight;
        if (previous) {
          ctx2d.imageSmoothingEnabled = false;
          ctx2d.drawImage(previous, 0, 0, nextWidth, nextHeight);
        } else {
          const [r, g, b] = colorLutRef.current[0];
          ctx2d.fillStyle = `rgb(${r}, ${g}, ${b})`;
          ctx2d.fillRect(0, 0, nextWidth, nextHeight);
        }
        invalidateRenderResources();
      }

      renderStateRef.current.pixelAccumulator = 0;
    });
    resizeObserver.observe(canvas);

    scheduleNextRender(() => void render());

    return () => {
      cancelScheduledRender();
      resizeObserver.disconnect();
      invalidateRenderResources();
      if (nodesRef.current) {
        nodesRef.current.source.disconnect();
        nodesRef.current.analyser.disconnect();
        nodesRef.current.audioCtx.close();
        nodesRef.current = null;
      }
    };
  }, [stream, canvasRef]);
};

/**
 * Colonna della cascata nitida: `db` (dB per bin) → livelli 0-255 per riga
 * in `rows` (riga 0 = frequenza più alta, `hi`; ultima = `lo`). Disegna solo
 * i picchi, come righe sottili alla loro frequenza interpolata, con la stessa
 * luminosità della cascata classica (-70…-30 dB).
 */
export function drawSharpColumn(
  db: Float32Array,
  lo: number,
  hi: number,
  rows: Uint8Array,
  holdDb: Float32Array,
  dt: number,
  scratch: number[],
  /** 1 dove c'era un picco nella colonna prima (aggiornato qui) */
  seen?: Uint8Array,
  /** posizione (in bin) del picco disegnato prima, per una riga senza onde */
  lastPos?: Float32Array,
) {
  rows.fill(0);
  const height = rows.length;
  const span = Math.max(1, hi - lo);
  scratch.length = 0;
  for (let i = lo; i <= hi; i++) if (Number.isFinite(db[i])) scratch.push(db[i]);
  if (!scratch.length) return;
  scratch.sort((a, b) => a - b);
  const floor = scratch[Math.floor(scratch.length * 0.3)];
  const decay = SHARP_HOLD_DECAY_DB_S * Math.min(dt, 0.5);
  for (let i = lo; i <= hi; i++) holdDb[i] -= decay;

  const half = (SHARP_PROFILE.length - 1) / 2;
  const current: number[] = [];
  const positions: number[] = [];
  for (let i = lo + 1; i < hi; i++) {
    const v = db[i];
    if (!(v >= db[i - 1] && v > db[i + 1])) continue; // non è un picco
    // sotto il nero della classica o dentro il rumore: niente
    if (v <= CLASSIC_MIN_DB || v - floor < SHARP_GATE_DB) continue;
    // livello del tasto abbassato a questa frequenza
    for (let k = i - 1; k <= i + 1; k++) if (holdDb[k] < v) holdDb[k] = v;
    const near = seen ? seen[i - 1] || seen[i] || seen[i + 1] : 1;
    // isteresi: per accendere serve -6 dB dal tasto abbassato, per restare
    // accesi basta -12 dB (QSB e HamNoise non spezzano più le linee)
    const off = holdDb[i] - SHARP_HALF_DB * 2;
    if (v < (near ? off : holdDb[i] - SHARP_HALF_DB)) continue;
    // un picco isolato in una sola colonna è rumore o il "clic" del tasto:
    // si disegna solo se c'era già un picco lì vicino nella colonna prima
    // (solo con colonne brevi: con finestre lunghe, come in Pile-up, un punto
    // occupa appena 1-2 colonne e sparirebbe)
    current.push(i);
    if (seen && dt <= PERSIST_MAX_COLUMN_S && !near) {
      positions.push(NaN);
      continue;
    }
    const keyed = Math.min(1, (v - off) / SHARP_HALF_DB);
    const value = Math.min(255, ((v - CLASSIC_MIN_DB) / (CLASSIC_MAX_DB - CLASSIC_MIN_DB)) * 255 * keyed);
    // frequenza esatta del picco (parabola sui tre bin), smussata nel tempo
    const a = db[i - 1], c = db[i + 1];
    const den = a - 2 * v + c;
    let pos = i + (den < 0 ? (0.5 * (a - c)) / den : 0);
    // la posizione resta in memoria anche tra un segno e l'altro: i punti
    // della stessa stazione cadono sulla stessa riga (niente trattini storti)
    if (lastPos) {
      for (let k = i - 1; k <= i + 1; k++) {
        const p = lastPos[k];
        if (Number.isFinite(p) && Math.abs(p - pos) < 1) {
          pos = p + (pos - p) * SHARP_POS_SMOOTH;
          break;
        }
      }
    }
    positions.push(pos);
    const y = Math.round(height - 1 - ((pos - lo) / span) * (height - 1));
    for (let k = 0; k < SHARP_PROFILE.length; k++) {
      const yy = y + k - half;
      if (yy < 0 || yy >= height) continue;
      const w = Math.round(value * SHARP_PROFILE[k]);
      if (w > rows[yy]) rows[yy] = w;
    }
  }
  if (seen) {
    seen.fill(0, lo, hi + 1);
    current.forEach((i, k) => {
      seen[i] = 1;
      const p = positions[k];
      if (lastPos && Number.isFinite(p)) {
        // la memoria sta in un solo bin: si cancella nei vicini
        lastPos[i - 1] = NaN;
        lastPos[i + 1] = NaN;
        lastPos[Math.round(p)] = p;
      }
    });
  }
}
