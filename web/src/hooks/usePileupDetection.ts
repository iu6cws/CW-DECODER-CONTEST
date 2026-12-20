import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  PILEUP_LOCK_SNR_THRESHOLD_DB,
  PILEUP_RELEASE_SNR_THRESHOLD_DB,
} from "../const";
import type { AudioBufferState } from "./useAudioProcessing";
import { waitForNextAudioChunk } from "../useDecode";
import {
  detectCwBins,
  loadModel,
  resetCwDetectionState,
} from "../utils/inference";
import type { InferenceBackend } from "../utils/inferenceProtocol";
import { findEchoTracks } from "../utils/cwAnalysis";
import { SAMPLE_RATE } from "../const";

// Una stazione forte può comparire anche a un'altra frequenza (armonica,
// immagine, distorsione della catena audio) e veniva decodificata due volte.
// Ogni secondo, o quando cambiano le tracce, si nascondono le copie: stessa
// manipolazione di un'altra traccia ma molto più deboli (IU6CWS 1.8.0).
const ECHO_CHECK_MS = 1000;
const ECHO_AUDIO_SECONDS = 6;
import {
  getConfirmedPileupTracks,
  pileupTracksChanged,
  type PileupTrack,
  updateTrackedPileupCandidates,
  type TrackedPileupCandidate,
} from "../utils/pileupCandidates";

type UsePileupDetectionParams = {
  stream: MediaStream | null;
  backend: InferenceBackend;
  audioBufferRef: MutableRefObject<AudioBufferState>;
  enabled: boolean;
  minFreqHz: number;
  maxFreqHz: number;
};

type UsePileupDetectionResult = {
  tracks: PileupTrack[];
  loaded: boolean;
  loadError: string | null;
  isDetecting: boolean;
};

export const usePileupDetection = ({
  stream,
  backend,
  audioBufferRef,
  enabled,
  minFreqHz,
  maxFreqHz,
}: UsePileupDetectionParams): UsePileupDetectionResult => {
  const [tracks, setTracks] = useState<PileupTrack[]>([]);
  const [isDetecting, setIsDetecting] = useState(false);
  const [loadedBackend, setLoadedBackend] =
    useState<InferenceBackend | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const trackedCandidatesRef = useRef<TrackedPileupCandidate[]>([]);
  const reportedTracksRef = useRef<PileupTrack[]>([]);
  const nextTrackIdRef = useRef(1);
  const loaded = loadedBackend === backend;

  useEffect(() => {
    setLoadError(null);
  }, [backend]);

  useEffect(() => {
    if (!enabled || loaded) {
      return;
    }

    let cancelled = false;
    setLoadError(null);

    void loadModel("en", backend, "narrow")
      .then(() => {
        if (!cancelled) {
          setLoadedBackend(backend);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Failed to load pileup model.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [backend, enabled, loaded]);

  useEffect(() => {
    if (!stream || !loaded || !enabled) {
      setIsDetecting(false);
      trackedCandidatesRef.current = [];
      reportedTracksRef.current = [];
      setTracks([]);
      if (loaded) {
        void resetCwDetectionState(backend);
      }
      return;
    }

    let cancelled = false;
    setIsDetecting(true);

    const detectLoop = async () => {
      let lastAudioVersion = -1;
      let echoIds = new Set<number>();
      let echoCheckedAt = 0;
      let echoTrackKey = "";

      while (!cancelled) {
        const audioVersion = audioBufferRef.current.version;
        if (audioVersion === lastAudioVersion) {
          await waitForNextAudioChunk(
            audioBufferRef,
            audioVersion,
            () => cancelled,
          );
          if (cancelled) {
            return;
          }
          continue;
        }

        lastAudioVersion = audioVersion;

        const result = await detectCwBins(
          audioBufferRef.current.samples,
          backend,
          minFreqHz,
          maxFreqHz,
          PILEUP_LOCK_SNR_THRESHOLD_DB,
          PILEUP_RELEASE_SNR_THRESHOLD_DB,
          reportedTracksRef.current.map((track) => track.frequency),
        );
        if (cancelled) {
          return;
        }

        const now = performance.now();
        trackedCandidatesRef.current = updateTrackedPileupCandidates(
          trackedCandidatesRef.current,
          result,
          now,
          () => nextTrackIdRef.current++,
        );

        const allTracks = getConfirmedPileupTracks(
          trackedCandidatesRef.current,
          now,
        );
        const trackKey = allTracks.map((track) => track.id).join(",");
        if (trackKey !== echoTrackKey || now - echoCheckedAt >= ECHO_CHECK_MS) {
          const samples = audioBufferRef.current.samples;
          echoIds = findEchoTracks(
            allTracks,
            samples.subarray(Math.max(0, samples.length - ECHO_AUDIO_SECONDS * SAMPLE_RATE)),
          );
          echoCheckedAt = now;
          echoTrackKey = trackKey;
        }
        const confirmedTracks = allTracks.filter((track) => !echoIds.has(track.id));

        if (pileupTracksChanged(reportedTracksRef.current, confirmedTracks)) {
          reportedTracksRef.current = confirmedTracks;
          setTracks(confirmedTracks);
        }
      }
    };

    void detectLoop();

    return () => {
      cancelled = true;
      setIsDetecting(false);
      trackedCandidatesRef.current = [];
      reportedTracksRef.current = [];
      setTracks([]);
      nextTrackIdRef.current = 1;
      void resetCwDetectionState(backend);
    };
  }, [
    audioBufferRef,
    backend,
    enabled,
    loaded,
    maxFreqHz,
    minFreqHz,
    stream,
  ]);

  return { tracks, loaded, loadError, isDetecting };
};
