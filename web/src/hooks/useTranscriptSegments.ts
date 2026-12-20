// Testo mostrato nella modalità Normale (IU6CWS 1.8.0): parole corrette e
// a capo con l'ora quando cambia stazione, dopo una pausa o un cambio di
// frequenza. I segmenti originali restano intatti (servono a WPM e riascolto).
import { useMemo, useRef } from "react";
import type { StreamingDecodeSegment } from "./useStreamingDecode";
import { correctLane, countSeenCalls, type CorrectorContext } from "../utils/textCorrector";
import { lineStarts, utcLabel } from "../utils/cwAnalysis";
import { scpKnown } from "../utils/dx";

const RECHECK = 40;
const SEEN_WINDOW = 400;

type Options = {
  correct: boolean;
  lineBreaks: boolean;
  scpOn: boolean;
  myCall: string;
  /** cambia quando l'SCP è stato caricato o aggiornato */
  dxTick: number;
};

export function useTranscriptSegments(
  segments: StreamingDecodeSegment[],
  { correct, lineBreaks, scpOn, myCall, dxTick }: Options,
): StreamingDecodeSegment[] {
  // Le righe vecchie non si ricorreggono a ogni segmento nuovo: solo le
  // ultime RECHECK, le altre restano come erano (sessioni lunghe in gara).
  const cacheRef = useRef(new Map<number, { source: unknown; result: StreamingDecodeSegment }>());
  const corrected = useMemo(() => {
    const cache = cacheRef.current;
    if (!correct) {
      cache.clear();
      return segments;
    }
    const ctx: CorrectorContext = {
      scpKnown: scpOn ? scpKnown : () => null,
      myCall: myCall.trim().toUpperCase(),
      seen: countSeenCalls(segments.slice(-SEEN_WINDOW).map((s) => s.en)),
    };
    const recheckFrom = segments.length - RECHECK;
    const out = segments.map((segment, index) => {
      if (!segment.en) return segment;
      const cached = cache.get(segment.id);
      if (cached && cached.source === segment.en && index < recheckFrom) {
        return cached.result.id === segment.id && cached.result.en ? { ...segment, en: cached.result.en } : segment;
      }
      const en = correctLane(segment.en, ctx);
      const result = en === segment.en ? segment : { ...segment, en };
      cache.set(segment.id, { source: segment.en, result });
      return result;
    });
    if (cache.size > segments.length + 100) {
      const ids = new Set(segments.map((s) => s.id));
      for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id);
    }
    return out;
    // dxTick: si ricalcola quando arriva l'SCP (la cache tiene le righe vecchie)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segments, correct, scpOn, myCall, dxTick]);

  return useMemo(() => {
    if (!lineBreaks) return corrected;
    const starts = lineStarts(corrected);
    return corrected.map((segment) => {
      const start = starts.get(segment.id);
      return start
        ? { ...segment, lineStart: { time: utcLabel(segment.wallTime), ...start } }
        : segment;
    });
  }, [corrected, lineBreaks]);
}

/** Testo da copiare, con le righe e l'ora come sullo schermo. */
export function transcriptPlainText(segments: StreamingDecodeSegment[]): string {
  let out = "";
  for (const segment of segments) {
    const text = segment.en?.text;
    if (!text) continue;
    if (segment.lineStart) out += `${out ? "\n" : ""}${segment.lineStart.time}  ${text}`;
    else out += `${out ? " " : ""}${text}`;
  }
  return out;
}
