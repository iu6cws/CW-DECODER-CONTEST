// Storia del testo di ogni stazione in Pile-up (IU6CWS 1.7.0).
// Il Pile-up decodifica sempre l'ultima finestra (8-24 s): ogni lettera sta in
// un fotogramma (30 ms), quindi conosciamo l'istante in cui è stata trasmessa.
// Una lettera entra nella storia quando è "assestata" (abbastanza lontana dal
// bordo destro, dove il modello può ancora cambiare idea) e solo se è più
// recente dell'ultima già presa: così le finestre sovrapposte non la duplicano.
// Gli spazi tra le parole si ricavano dalla pausa, misurata in punti Morse.
import { useEffect, useRef, useState } from "react";
import type { PileupTrack } from "../utils/pileupCandidates";
import { estimateWpmFromFrames, morseUnits } from "../utils/morse";
import { OUTPUT_HOP_LENGTH, SAMPLE_RATE } from "../const";
import type { PileupTiming } from "./usePileupDecode";

const SETTLE_SECONDS = 2.0; // lettere più giovani possono ancora cambiare
const SAME_CHAR_SECONDS = 0.075; // stessa lettera vista in due decodifiche (±1 fotogramma)
const KEEP_CHARS = 220;
const FORGET_MS = 3 * 60_000; // stazione sparita da 3 minuti: storia cancellata
const INHERIT_HZ = 30; // nuova traccia sulla stessa frequenza: riprende la storia

export type PileupHistoryEntry = {
  text: string;
  frequency: number;
  wpm: number | null;
  lastCharAt: number; // secondi di audio dall'avvio
  lastSeenMs: number;
};

type Entry = PileupHistoryEntry & { lastChar: string };

export function usePileupHistory(
  textMap: Record<number, string>,
  timing: PileupTiming | null,
  tracks: PileupTrack[],
  enabled: boolean,
) {
  const entriesRef = useRef<Map<number, Entry>>(new Map());
  const lastTextRef = useRef<Record<number, string>>({});
  const [history, setHistory] = useState<Record<number, PileupHistoryEntry>>({});

  useEffect(() => {
    if (!enabled) {
      entriesRef.current = new Map();
      lastTextRef.current = {};
      setHistory({});
      return;
    }
    if (!timing) return;
    const nowMs = performance.now();
    // istanti presi dal conteggio dei campioni audio, non dall'orologio:
    // così la stessa lettera cade nello stesso punto in ogni decodifica
    const bufferStart = timing.endSample - timing.bufferLength;
    const end = timing.endSample / SAMPLE_RATE;
    const entries = entriesRef.current;
    let changed = false;

    for (const track of tracks) {
      let entry = entries.get(track.id);
      if (!entry) {
        // stessa stazione con un numero di traccia nuovo: riprende la sua storia
        const active = new Set(tracks.map((t) => t.id));
        let bestId: number | null = null;
        let bestDiff = INHERIT_HZ;
        for (const [id, e] of entries) {
          const diff = Math.abs(e.frequency - track.frequency);
          if (!active.has(id) && diff <= bestDiff) {
            bestDiff = diff;
            bestId = id;
          }
        }
        if (bestId !== null) {
          entry = entries.get(bestId)!;
          entries.delete(bestId);
        } else {
          entry = { text: "", frequency: track.frequency, wpm: null, lastCharAt: 0, lastSeenMs: nowMs, lastChar: "" };
        }
        entries.set(track.id, entry);
        changed = true;
      }
      entry.frequency = track.frequency;
      entry.lastSeenMs = nowMs;

      const text = textMap[track.id] ?? "";
      // testo tenuto fermo dal decoder (nessuna decodifica nuova): niente da fare
      if (!text || text === lastTextRef.current[track.id]) continue;
      lastTextRef.current[track.id] = text;

      const wpm = estimateWpmFromFrames(text);
      if (wpm != null) entry.wpm = entry.wpm == null ? wpm : entry.wpm * 0.7 + wpm * 0.3;
      const dit = 1.2 / (entry.wpm ?? 25);

      const chars = Array.from(text);
      let added = "";
      chars.forEach((char, frame) => {
        if (char === " ") return;
        const at = (bufferStart + frame * OUTPUT_HOP_LENGTH) / SAMPLE_RATE;
        if (at < 0 || end - at < SETTLE_SECONDS) return;
        if (at <= entry!.lastCharAt + SAME_CHAR_SECONDS) return;
        if (entry!.lastCharAt > 0) {
          // pausa tra le lettere: 3 punti; tra le parole: 7. Soglia a metà.
          const gap = (at - entry!.lastCharAt) / dit;
          if (gap > morseUnits(char) + 5) added += " ";
        }
        added += char;
        entry!.lastCharAt = at;
        entry!.lastChar = char;
      });
      if (added) {
        let next = (entry.text + added).replace(/\s+/g, " ").trimStart();
        if (next.length > KEEP_CHARS) {
          next = next.slice(-KEEP_CHARS);
          const cut = next.indexOf(" ");
          if (cut > 0 && cut < 20) next = next.slice(cut + 1);
        }
        entry.text = next;
        changed = true;
      }
    }

    for (const [id, e] of entries) {
      if (nowMs - e.lastSeenMs > FORGET_MS) {
        entries.delete(id);
        delete lastTextRef.current[id];
        changed = true;
      }
    }

    if (changed) {
      const out: Record<number, PileupHistoryEntry> = {};
      for (const [id, e] of entries) {
        out[id] = { text: e.text, frequency: e.frequency, wpm: e.wpm, lastCharAt: e.lastCharAt, lastSeenMs: e.lastSeenMs };
      }
      setHistory(out);
    }
  }, [textMap, timing, tracks, enabled]);

  return history;
}
