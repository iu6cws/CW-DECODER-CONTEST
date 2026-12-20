// Registro delle sessioni (IU6CWS 1.9.0): il testo decodificato viene salvato
// in un file per giorno, con ora UTC e frequenza di ogni riga.
import { useEffect, useRef } from "react";
import type { StreamingDecodeSegment } from "./useStreamingDecode";
import type { RigInfo } from "./useCat";
import { formatMhz } from "./useKeyer";

const FLUSH_MS = 30_000;
export const sessionBridge = () => (typeof window !== "undefined" ? window.deepcw?.session : undefined);

const stamp = (ms: number) => {
  const d = new Date(ms).toISOString();
  return `${d.slice(0, 10)} ${d.slice(11, 16)}z`;
};

/**
 * Salva le righe nuove ogni 30 s e quando l'ascolto si ferma. Ogni riga che
 * comincia (ora a inizio riga sullo schermo) diventa una riga del file.
 */
export function useSessionLog(
  segments: StreamingDecodeSegment[],
  rig: RigInfo | null,
  enabled: boolean,
  listening: boolean,
) {
  const savedId = useRef(0);
  const pending = useRef<string[]>([]);
  const line = useRef("");
  const rigRef = useRef(rig);
  rigRef.current = rig;

  // le righe nuove entrano nel buffer
  useEffect(() => {
    if (!enabled) {
      savedId.current = segments[segments.length - 1]?.id ?? savedId.current;
      return;
    }
    for (const s of segments) {
      if (s.id <= savedId.current || !s.en?.text) continue;
      savedId.current = s.id;
      if (s.lineStart || !line.current) {
        if (line.current) pending.current.push(line.current);
        const r = rigRef.current;
        const where = r ? `  ${formatMhz(r.mhz)}${r.mode ? ` ${r.mode}` : ""}` : "";
        line.current = `${stamp(s.wallTime)}${where}  ${s.en.text}`;
      } else {
        line.current += ` ${s.en.text}`;
      }
    }
  }, [segments, enabled]);

  // scrittura su file
  useEffect(() => {
    const bridge = sessionBridge();
    if (!bridge || !enabled) return;
    const flush = (all: boolean) => {
      if (all && line.current) {
        pending.current.push(line.current);
        line.current = "";
      }
      if (!pending.current.length) return;
      const text = pending.current.join("\n");
      pending.current = [];
      void bridge.append(text);
    };
    const id = window.setInterval(() => flush(false), FLUSH_MS);
    return () => {
      window.clearInterval(id);
      flush(true);
    };
  }, [enabled, listening]);
}

