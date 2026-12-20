import { Box } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { DecodeDisplay } from "./DecodeDisplay";
import { MIN_FREQ_HZ, MAX_FREQ_HZ } from "./const";
import type { PileupTrack } from "./utils/pileupCandidates";
import { estimateWpmFromFrames } from "./utils/morse";
import { SNR_NOISE_FLOOR_DB } from "./hooks/useSignalMeter";
import type { PileupHistoryEntry } from "./hooks/usePileupHistory";
import { renderStyledText } from "./utils/renderText";
import { lastCallsign } from "./utils/exchange";

type PileupOverlayProps = {
  tracks: PileupTrack[];
  textMap: Record<number, string>;
  isDecoding: boolean;
  decodeWindowSeconds: number;
  minFreqHz?: number;
  maxFreqHz?: number;
  fontSize?: number;
  textColor?: string;
  // IU6CWS 1.7.0: storia del testo di ogni stazione, a sinistra
  history?: Record<number, PileupHistoryEntry>;
  onCallsignClick?: (call: string) => void;
  callsignInfo?: (call: string) => { className?: string; title?: string };
  /** S/N misurato sull'audio della radio, prima di HamNoise (1.8.0). */
  snrOverride?: Record<number, number | null>;
  /** Battimento zero sulla stazione (Hz audio) e suo nominativo (2.0.0). */
  onZeroBeat?: (audioHz: number, call?: string) => void;
};

const HISTORY_LINES = 3;
const BOX_GAP_PX = 4;

export const PileupOverlay = ({
  tracks,
  textMap,
  isDecoding,
  decodeWindowSeconds,
  minFreqHz = MIN_FREQ_HZ,
  maxFreqHz = MAX_FREQ_HZ,
  fontSize = 20,
  textColor,
  history,
  onCallsignClick,
  callsignInfo,
  snrOverride,
  onZeroBeat,
}: PileupOverlayProps) => {
  const snrOf = (track: PileupTrack) =>
    snrOverride && track.id in snrOverride
      ? snrOverride[track.id]
      : track.snrDb == null
        ? null
        : Math.max(0, track.snrDb - SNR_NOISE_FLOOR_DB);
  const range = maxFreqHz - minFreqHz;
  const { ref, height } = useElementSize<HTMLDivElement>();

  // Riquadri della storia: all'altezza della stazione, spostati quanto basta
  // per non sovrapporsi quando due stazioni sono vicine in frequenza.
  const historyFont = Math.max(13, Math.round(fontSize * 0.72));
  const boxHeight = Math.round(historyFont * 1.4 * HISTORY_LINES + historyFont * 1.25 + 14);
  const boxes = history && height > 0
    ? tracks
        .map((track) => ({
          track,
          entry: history[track.id],
          center: ((maxFreqHz - track.frequency) / range) * height,
        }))
        // solo le stazioni che hanno già del testo: niente riquadri vuoti per il rumore
        .filter((b) => b.entry?.text)
        .sort((a, b) => a.center - b.center)
    : [];
  let nextFree = 0;
  const placed = boxes.map((b) => {
    let top = Math.max(nextFree, b.center - boxHeight / 2);
    top = Math.min(top, Math.max(0, height - boxHeight));
    nextFree = top + boxHeight + BOX_GAP_PX;
    return { ...b, top };
  });
  // se in fondo non c'è posto, risali
  for (let i = placed.length - 2; i >= 0; i--) {
    const limit = placed[i + 1].top - boxHeight - BOX_GAP_PX;
    if (placed[i].top > limit) placed[i].top = Math.max(0, limit);
  }

  return (
    <Box
      ref={ref}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {tracks.map((track) => {
        const text = textMap[track.id] ?? "";
        const topPercent = ((maxFreqHz - track.frequency) / range) * 100;
        // velocità e segnale di ogni stazione (IU6CWS 1.7.0)
        const wpm = estimateWpmFromFrames(text);
        const snr = snrOf(track);

        return (
          <Box
            key={track.id}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `${topPercent}%`,
              transform: "translateY(-50%)",
            }}
          >
            <DecodeDisplay
              text={text}
              isDecoding={isDecoding}
              backgroundColor="transparent"
              decodeWindowSeconds={decodeWindowSeconds}
              height={Math.round(fontSize * 1.6)}
              fontSize={fontSize}
              textStroke
              textColor={textColor}
            />
            {(() => {
              // nominativo sulla traccia, come CW Skimmer (1.9.0)
              const call = lastCallsign(history?.[track.id]?.text ?? text, "");
              return call ? (
                <span
                  className={`track-call callsign${onCallsignClick ? " callsign-click" : ""}`}
                  onClick={onCallsignClick ? () => onCallsignClick(call) : undefined}
                >
                  {call}
                </span>
              ) : null;
            })()}
            {!history && (wpm != null || snr != null) && (
              <span className="pileup-meter">
                {wpm != null && `${Math.round(wpm)} WPM`}
                {wpm != null && snr != null && " · "}
                {snr != null && `${snr} dB`}
              </span>
            )}
          </Box>
        );
      })}

      {placed.map(({ track, entry, top }) => {
        const snr = snrOf(track);
        const wpm = entry!.wpm;
        return (
          <div
            key={`h${track.id}`}
            className={`pileup-history${onZeroBeat ? " pileup-history-zb" : ""}`}
            style={{ top, height: boxHeight, fontSize: historyFont }}
            onDoubleClick={
              onZeroBeat ? () => onZeroBeat(track.frequency, lastCallsign(entry!.text ?? "", "") ?? undefined) : undefined
            }
            title={onZeroBeat ? "Zero beat: doppio clic" : undefined}
          >
            <div className="pileup-history-head">
              <span>{track.frequency} Hz</span>
              {wpm != null && <span>{Math.round(wpm)} WPM</span>}
              {snr != null && <span>{snr} dB</span>}
              {onZeroBeat && (
                <button
                  type="button"
                  className="pileup-zb"
                  onClick={(e) => {
                    e.stopPropagation();
                    onZeroBeat(track.frequency, lastCallsign(entry!.text ?? "", "") ?? undefined);
                  }}
                  title="Zero beat"
                >
                  ZB
                </button>
              )}
            </div>
            {/* allineato in basso: si vedono sempre le ultime righe */}
            <div
              className="pileup-history-text"
              style={{ color: textColor, height: Math.round(historyFont * 1.4 * HISTORY_LINES) }}
            >
              <div>
              {entry!.text
                ? renderStyledText(
                    entry!.text,
                    undefined,
                    { highlight: true, onClick: onCallsignClick, info: callsignInfo },
                    `h${track.id}`,
                  )
                : "…"}
              </div>
            </div>
          </div>
        );
      })}
    </Box>
  );
};
