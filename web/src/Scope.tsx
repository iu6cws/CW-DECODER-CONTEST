import { memo, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Box } from "@mantine/core";
import { MIN_FREQ_HZ, MAX_FREQ_HZ } from "./const";
import { useSpectrogramRenderer } from "./hooks/useSpectrogramRenderer";
import { useCanvasInteraction } from "./hooks/useCanvasInteraction";
import { calculateBandPosition } from "./utils/frequencyUtils";
import type { WaterfallScheme } from "./utils/colorUtils";

type ScopeProps = {
  stream: MediaStream;
  setFilterFreq: (freq: number) => void;
  filterFreq: number | null;
  filterWidth: number;
  decodeWindowSeconds: number;
  disableInteraction?: boolean;
  height?: number;
  minFreqHz?: number;
  maxFreqHz?: number;
  brightness?: number;
  maxDevicePixelRatio?: number;
  /** Doppio clic: frequenza audio del segnale cliccato (battimento zero, IU6CWS 1.7.0). */
  onDoubleClickFreq?: (freq: number) => void;
  /** Righe sottili e sfondo pulito (1.8.0). */
  sharp?: boolean;
  /** Schema di colori (1.9.0). */
  scheme?: WaterfallScheme;
  /** Trascinando i bordi del filtro: nuova larghezza in Hz (1.9.0). */
  onWidthDrag?: (widthHz: number) => void;
  /** Etichetta sul filtro, a destra (ultimo nominativo, 1.9.0). */
  bandLabel?: string;
  /** Controlli sopra la cascata, in alto a destra (1.9.0). */
  overlay?: ReactNode;
  /** Scala delle frequenze a sinistra (1.9.0). */
  showScale?: boolean;
};

/** Tacche della scala: passo in Hz secondo quanto è alta la cascata. */
function scaleTicks(minHz: number, maxHz: number, heightPx: number) {
  const span = maxHz - minHz;
  const pxPer100 = (heightPx * 100) / span;
  const label = pxPer100 >= 16 ? 100 : pxPer100 >= 8 ? 200 : 500;
  const out: { hz: number; label: boolean }[] = [];
  for (let hz = Math.ceil(minHz / 100) * 100; hz <= maxHz; hz += 100) {
    out.push({ hz, label: hz % label === 0 });
  }
  return out;
}

export const Scope = memo(function Scope({
  stream,
  setFilterFreq,
  filterFreq,
  filterWidth,
  decodeWindowSeconds,
  disableInteraction,
  height = 256,
  minFreqHz = MIN_FREQ_HZ,
  maxFreqHz = MAX_FREQ_HZ,
  brightness,
  maxDevicePixelRatio,
  onDoubleClickFreq,
  sharp,
  scheme,
  onWidthDrag,
  bandLabel,
  overlay,
  showScale = true,
}: ScopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useSpectrogramRenderer({
    stream,
    canvasRef,
    decodeWindowSeconds,
    minFreqHz,
    maxFreqHz,
    brightness,
    maxDevicePixelRatio,
    sharp,
    scheme,
  });

  useCanvasInteraction({
    canvasRef,
    filterFreq,
    setFilterFreq,
    enabled: !disableInteraction,
    minFreqHz,
    maxFreqHz,
    onDoubleClickFreq,
  });

  const { topPercent, heightPercent } = calculateBandPosition(
    filterFreq,
    filterWidth,
    minFreqHz,
    maxFreqHz,
  );
  const range = maxFreqHz - minFreqHz;
  const yToHz = (clientY: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return maxFreqHz - ((clientY - rect.top) / rect.height) * range;
  };

  // maniglie: trascinando il bordo alto o basso la banda si allarga o si stringe
  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!onWidthDrag || filterFreq == null) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => {
      const hz = yToHz(e.clientY);
      if (hz != null) onWidthDrag(Math.max(20, Math.abs(hz - filterFreq) * 2));
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  };

  const ticks = showScale ? scaleTicks(minFreqHz, maxFreqHz, height) : [];

  return (
    <Box ref={boxRef} style={{ position: "relative", width: "100%" }} className="scope-box">
      <Box
        component="canvas"
        ref={canvasRef}
        style={{
          display: "block",
          background: "var(--mantine-color-dark-9)",
          width: "100%",
          height: `${height}px`,
        }}
      />
      {ticks.length > 0 && (
        <div className="scope-scale" aria-hidden="true">
          {ticks.map(({ hz, label }) => (
            <span
              key={hz}
              className={`scope-tick${label ? " scope-tick-label" : ""}`}
              style={{ top: `${((maxFreqHz - hz) / range) * 100}%` }}
            >
              {label ? hz : ""}
            </span>
          ))}
        </div>
      )}
      {!disableInteraction && filterFreq != null && (
        <div
          className="scope-band"
          style={{ top: `${topPercent}%`, height: `${heightPercent}%` }}
        >
          {onWidthDrag && (
            <>
              <div className="scope-grip scope-grip-top" onPointerDown={startDrag} title="↕" />
              <div className="scope-grip scope-grip-bottom" onPointerDown={startDrag} title="↕" />
            </>
          )}
          {bandLabel && <span className="scope-band-label">{bandLabel}</span>}
        </div>
      )}
      {overlay && <div className="scope-overlay">{overlay}</div>}
    </Box>
  );
});
