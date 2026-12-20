import { useState, useRef, useEffect, useMemo, useCallback, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useElementSize, useViewportSize } from "@mantine/hooks";
import {
  DEFAULT_DECODE_CENTER_FREQ_HZ,
  DEFAULT_DECODE_BANDWIDTH_HZ,
  DEFAULT_DECODE_WINDOW_S,
  DECODE_WINDOW_OPTIONS,
  SAMPLE_RATE,
  DEFAULT_PILEUP_FONT_SIZE,
  DEFAULT_PILEUP_WINDOW_S,
  PILEUP_FONT_SIZE_OPTIONS,
  TEXT_COLORS,
  textColorValue,
  type TextColorId,
  PILEUP_WINDOW_OPTIONS,
  type PileupWindowSeconds,
  PILEUP_MIN_FREQ_HZ,
  PILEUP_MAX_FREQ_HZ,
  type DecodeWindowSeconds,
} from "./const";
import { Scope } from "./Scope";
import { useDecode } from "./useDecode";
import { useAudioProcessing } from "./hooks/useAudioProcessing";
import { useAudioPassthrough } from "./hooks/useAudioPassthrough";
import { useFilteredPassthroughStream } from "./hooks/useFilteredPassthroughStream";
import { useDenoisedStream } from "./hooks/useDenoisedStream";
import { useAfc } from "./hooks/useAfc";
import { KeyerBar, KeyerSettingsPanel, LoggerSettingsPanel } from "./Keyer";
import {
  isKeyerAvailable,
  useKeyerSettings,
  useKeyerStatus,
} from "./hooks/useKeyer";
import { useLoadProgress } from "./hooks/useLoadProgress";
import { usePileupDecode } from "./hooks/usePileupDecode";
import { usePileupDetection } from "./hooks/usePileupDetection";
import { usePersistedState } from "./hooks/usePersistedState";
import { useStreamingDecode } from "./hooks/useStreamingDecode";
import { DecodeDisplay } from "./DecodeDisplay";
import { BenchmarkPanel } from "./BenchmarkPanel";
import { LoadProgressBars } from "./LoadProgressBars";
import { PileupOverlay } from "./PileupOverlay";
import { TextStyleControls } from "./TextStyle";
import { StreamingTranscriptDisplay } from "./StreamingTranscriptDisplay";
import { renderStyledText } from "./utils/renderText";
import { useSignalMeter } from "./hooks/useSignalMeter";
import { transcriptPlainText, useTranscriptSegments } from "./hooks/useTranscriptSegments";
import { measureToneSnr, utcLabel, type LineStartReason } from "./utils/cwAnalysis";
import { useDxData, useStationSettings, useUpdateCheck, useWorked } from "./hooks/useStation";
import { useLoggerName } from "./hooks/useKeyer";
import { catBridge, useRigInfo } from "./hooks/useCat";
import { TopBar } from "./TopBar";
import { RadioPanel, type RadioSlot } from "./RadioPanel";
import { findModel } from "./radioModels";
import type { CatConfig } from "./i18n";
import { CatSettingsPanel, QsoLogSettingsPanel } from "./RadioSettings";
import { CommandPalette, type Command } from "./CommandPalette";
import { SessionViewer } from "./SessionLog";
import { sessionBridge, useSessionLog } from "./hooks/useSessionLog";
import { Wizard } from "./Wizard";
import { APP_THEMES, themeLabel, type AppTheme } from "./utils/theme";
import { WATERFALL_SCHEMES, type WaterfallScheme } from "./utils/colorUtils";
import { useMantineColorScheme } from "@mantine/core";
import { ReplayControls, StationSettingsPanel } from "./Station";
import { callsignInfoFor, useReplayBuffer, useZeroBeat } from "./hooks/useStationTools";
import { lastCallsign, lastExchange } from "./utils/exchange";
import { useContest } from "./hooks/useContest";
import { useQsoLog } from "./hooks/useQsoLog";
import { contestFileBase, expectedExchange, parseReceived, toAdif } from "./contests";
import { ContestSettingsPanel } from "./ContestSettings";
import { ContestDock } from "./ContestDock";
import { bearingDistance, locatorToLatLon, lookupDxcc } from "./utils/dx";
import { OnlineSettingsPanel } from "./OnlineSettings";
import { UpdateBanner } from "./UpdateBanner";
import { useCluster } from "./hooks/useCluster";
import { usePileupHistory } from "./hooks/usePileupHistory";
import type { PileupTrack } from "./utils/pileupCandidates";
import { NativeSelect } from "@mantine/core";
import { setEnglishModelChoice } from "./utils/inference";
import type { EnglishModelChoice } from "./utils/inferenceProtocol";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_OPTIONS as UI_LANGUAGE_OPTIONS,
  STRINGS,
  type Language,
} from "./i18n";
import {
  INFERENCE_BACKEND_OPTIONS,
  type InferenceBackend,
} from "./utils/inferenceProtocol";
import {
  hasMatchingOption,
  parseNumberOption,
  parseStringOption,
} from "./utils/optionUtils";

type DecoderMode = "normal" | "pileup" | "benchmark";
// 2.0.0: ordine Stazione (con salvataggio log) - Decoder - Contest - Radio (con audio) - Keyer - Aspetto.
// "audio" resta solo per leggere la scheda salvata dalle versioni precedenti (ora è dentro Radio).
type SettingsTab = "audio" | "station" | "decoder" | "contest" | "radio" | "keyer" | "appearance";
const SETTINGS_TABS = ["station", "decoder", "contest", "radio", "keyer", "appearance", "audio"] as const;
const PANEL_MIN = 300;
const PANEL_MAX = 900;
const isPanelWidth = (v: unknown): v is number => typeof v === "number" && v >= PANEL_MIN && v <= PANEL_MAX;
const isAppTheme = (v: unknown): v is AppTheme => APP_THEMES.includes(v as AppTheme);
const isScheme = (v: unknown): v is WaterfallScheme => WATERFALL_SCHEMES.includes(v as WaterfallScheme);
type DecoderLanguage = "EN" | "EN/JA";
type NoiseReductionMode = "off" | "listen" | "all";
const NR_MODE_OPTIONS = ["off", "listen", "all"] as const;
const NR_LEVEL_OPTIONS = [25, 50, 75, 100] as const;
const FONT_SIZE_OPTIONS = [18, 22, 26, 32, 40, 48] as const;
const SCOPE_HEIGHT_OPTIONS = [96, 160, 256] as const;
const IS_MAC =
  typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
const APP_NAME = "CW DECODER CONTEST";
const withLogName = (text: string, name: string) => text.replace(/\{LOG\}/g, name);

// 50 e 75 Hz (IU6CWS 1.5.0): sul banco di prova con pile-up simulato 50 Hz copia
// esatte 79/117 trasmissioni contro 68/117 a 150 Hz, e regge errori AFC fino a 15 Hz.
// larghezza della finestra del Pile-up (Hz), centrata sulla nota CW (2.0.0)
const PILEUP_SPAN_OPTIONS = [400, 600, 800, 1000, 1400, 1900] as const;
const FILTER_WIDTH_OPTIONS = [
  50,
  75,
  100,
  150,
  250,
  500,
  DEFAULT_DECODE_BANDWIDTH_HZ,
] as const;
const MODE_OPTIONS = ["normal", "pileup", "benchmark"] as const;
const AFC_OPTIONS = ["on", "off"] as const;
const MODEL_CHOICE_OPTIONS = ["original", "contest"] as const;
const isTextColor = (value: unknown): value is TextColorId =>
  TEXT_COLORS.some((c) => c.id === value);
type AfcMode = (typeof AFC_OPTIONS)[number];
// Narrow passband measured best on real recordings with QRM (IU6CWS tests).
const DEFAULT_FILTER_WIDTH_HZ = 150;
const BACKEND_OPTIONS: readonly InferenceBackend[] =
  INFERENCE_BACKEND_OPTIONS.map((option) => option.value);

export const Decoder = () => {
  const [mode, setMode] = usePersistedState<DecoderMode>(
    "decoder.mode",
    "normal",
    (value): value is DecoderMode => hasMatchingOption(value, MODE_OPTIONS),
  );
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [filterFreq, setFilterFreq] = useState(DEFAULT_DECODE_CENTER_FREQ_HZ);
  // New key so the narrower default also reaches existing installs.
  const [filterWidth, setFilterWidth] = usePersistedState<number>(
    "decoder.filterWidth.v2",
    DEFAULT_FILTER_WIDTH_HZ,
    (value): value is number => hasMatchingOption(value, FILTER_WIDTH_OPTIONS),
  );
  const language = "EN" as DecoderLanguage;
  const [pileupWindowSeconds, setPileupWindowSeconds] =
    usePersistedState<PileupWindowSeconds>(
      "decoder.pileupWindowSeconds",
      DEFAULT_PILEUP_WINDOW_S,
      (value): value is PileupWindowSeconds =>
        hasMatchingOption(value, PILEUP_WINDOW_OPTIONS),
    );
  // Colore e dimensione del testo decodificato, separati per Normale e Pile-up.
  const [normalTextColor, setNormalTextColor] = usePersistedState<TextColorId>(
    "ui.textColor.normal",
    "cream",
    isTextColor,
  );
  const [pileupTextColor, setPileupTextColor] = usePersistedState<TextColorId>(
    "ui.textColor.pileup",
    "yellow",
    isTextColor,
  );
  const [pileupFontSize, setPileupFontSize] = usePersistedState<number>(
    "ui.pileupFontSize",
    DEFAULT_PILEUP_FONT_SIZE,
    (value): value is number =>
      hasMatchingOption(value, PILEUP_FONT_SIZE_OPTIONS),
  );
  const [afcMode, setAfcMode] = usePersistedState<AfcMode>(
    "decoder.afc",
    "on",
    (value): value is AfcMode => hasMatchingOption(value, AFC_OPTIONS),
  );
  const [modelChoice, setModelChoice] = usePersistedState<EnglishModelChoice>(
    "decoder.englishModel",
    "original",
    (value): value is EnglishModelChoice =>
      hasMatchingOption(value, MODEL_CHOICE_OPTIONS),
  );
  // Prima di qualsiasi caricamento: il worker deve sapere quali pesi usare.
  setEnglishModelChoice(modelChoice);
  const station = useStationSettings();
  // ---- 2.0.0: banda, modello e AFC anche nel Pile-up
  const [pileupSpan, setPileupSpan] = usePersistedState<number>(
    "pileup.span",
    1900,
    (v): v is number => typeof v === "number" && (PILEUP_SPAN_OPTIONS as readonly number[]).includes(v),
  );
  const [pileupModel, setPileupModel] = usePersistedState<"narrow" | "standard">(
    "pileup.model",
    "narrow",
    (v): v is "narrow" | "standard" => v === "narrow" || v === "standard",
  );
  const [pileupAfc, setPileupAfc] = usePersistedState<AfcMode>(
    "pileup.afc",
    "on",
    (value): value is AfcMode => hasMatchingOption(value, AFC_OPTIONS),
  );
  // finestra del pile-up centrata sulla nota CW, larga quanto la banda scelta
  const pileupRange = useMemo(() => {
    if (pileupSpan >= PILEUP_MAX_FREQ_HZ - PILEUP_MIN_FREQ_HZ) return { min: PILEUP_MIN_FREQ_HZ, max: PILEUP_MAX_FREQ_HZ };
    let min = Math.round(station.cwPitch - pileupSpan / 2);
    min = Math.max(PILEUP_MIN_FREQ_HZ, Math.min(PILEUP_MAX_FREQ_HZ - pileupSpan, min));
    return { min, max: min + pileupSpan };
  }, [pileupSpan, station.cwPitch]);
  const [backend, setBackend] = usePersistedState<InferenceBackend>(
    "decoder.backend",
    "wasm",
    (value): value is InferenceBackend =>
      hasMatchingOption(value, BACKEND_OPTIONS),
  );
  const [decodeWindowSeconds, setDecodeWindowSeconds] =
    usePersistedState<DecodeWindowSeconds>(
      "decoder.decodeWindowSeconds",
      DEFAULT_DECODE_WINDOW_S,
      (value): value is DecodeWindowSeconds =>
        hasMatchingOption(value, DECODE_WINDOW_OPTIONS),
    );

  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>(
    [],
  );
  const [selectedAudioInput, _setSelectedAudioInput] =
    usePersistedState<string>(
      "decoder.selectedAudioInput",
      "",
      (value): value is string => typeof value === "string",
    );
  const [selectedAudioOutput, setSelectedAudioOutput] =
    usePersistedState<string>(
      "decoder.selectedAudioOutput",
      "",
      (value): value is string => typeof value === "string",
    );

  const pileupTracksRef = useRef<PileupTrack[]>([]);

  const isPileup = mode === "pileup";
  const isBenchmark = mode === "benchmark";
  const {
    isSupported: isPassthroughSupported,
    audioOutputDevices,
    syncAudioOutputDevices,
  } = useAudioPassthrough(selectedAudioOutput, () =>
    setSelectedAudioOutput(""),
  );
  const [nrMode, setNrMode] = usePersistedState<NoiseReductionMode>(
    "decoder.nrMode",
    "listen",
    (value): value is NoiseReductionMode =>
      hasMatchingOption(value, NR_MODE_OPTIONS),
  );
  const [nrLevel, setNrLevel] = usePersistedState<number>(
    "decoder.nrLevel",
    100,
    (value): value is number => hasMatchingOption(value, NR_LEVEL_OPTIONS),
  );
  const denoisedStream = useDenoisedStream({
    stream,
    active: nrMode !== "off" && mode !== "benchmark",
    wet: nrLevel / 100,
  });
  // Audio heard on THRU, and audio fed to the scope and the decoder.
  const listenStream =
    nrMode !== "off" && denoisedStream ? denoisedStream : stream;
  const decodeStream =
    nrMode === "all" && denoisedStream ? denoisedStream : stream;

  useEffect(() => {
    if (
      selectedAudioInput &&
      audioInputDevices.length > 0 &&
      !audioInputDevices.some(
        (device) => device.deviceId === selectedAudioInput,
      )
    ) {
      _setSelectedAudioInput("");
    }
  }, [audioInputDevices, selectedAudioInput, _setSelectedAudioInput]);

  useEffect(() => {
    if (!isBenchmark || !stream) {
      return;
    }

    stream.getTracks().forEach((track) => track.stop());
    setStream(null);
  }, [isBenchmark, stream]);

  const effectiveWindowSeconds = isPileup
    ? pileupWindowSeconds
    : decodeWindowSeconds;
  const progressLanguage = isPileup ? "EN" : language;

  const audioBufferRef = useAudioProcessing(
    decodeStream,
    effectiveWindowSeconds,
  );

  // Automatic frequency control: until a signal is locked the decoder reads
  // the whole band (as before); once locked it uses the narrow passband and
  // follows the signal.
  const afcEnabled = mode === "normal" && afcMode === "on" && stream !== null;
  const { locked: afcLocked, tuneManually } = useAfc({
    enabled: afcEnabled,
    audioBufferRef,
    filterFreq,
    filterWidth,
    setFilterFreq,
  });
  const searchingWholeBand = afcEnabled && !afcLocked;
  const decodeFilterFreq = searchingWholeBand
    ? DEFAULT_DECODE_CENTER_FREQ_HZ
    : filterFreq;
  const decodeFilterWidth = searchingWholeBand
    ? DEFAULT_DECODE_BANDWIDTH_HZ
    : filterWidth;

  useFilteredPassthroughStream({
    stream: listenStream,
    enabled: mode === "normal",
    selectedAudioOutput,
    filterFreq: isPileup ? null : decodeFilterFreq,
    filterWidth: decodeFilterWidth,
  });
  const loadProgress = useLoadProgress(
    backend,
    progressLanguage,
    isPileup ? pileupModel : "standard",
    isPileup,
  );

  const {
    loaded,
    loadError: normalLoadError,
    currentText,
    currentTextTick,
    currentTextVersion,
    isDecoding,
  } = useDecode({
    filterFreq: isPileup ? null : decodeFilterFreq,
    filterWidth: decodeFilterWidth,
    stream: decodeStream,
    language: isPileup ? "EN" : language,
    backend,
    decodeWindowSeconds: effectiveWindowSeconds,
    audioBufferRef,
    enabled: mode === "normal",
  });

  const {
    segments: streamingSegments,
    pendingText: streamingPendingText,
    loadError: streamingLoadError,
  } = useStreamingDecode({
    filterFreq: isPileup ? null : decodeFilterFreq,
    filterWidth: decodeFilterWidth,
    stream: decodeStream,
    language: isPileup ? "EN" : language,
    backend,
    enabled: mode === "normal",
  });

  const {
    tracks: pileupTracks,
    isDetecting: isPileupDetecting,
    loaded: pileupDetectionLoaded,
    loadError: pileupDetectionLoadError,
  } = usePileupDetection({
    stream: decodeStream,
    backend,
    audioBufferRef,
    enabled: isPileup,
    minFreqHz: pileupRange.min,
    maxFreqHz: pileupRange.max,
  });

  useEffect(() => {
    pileupTracksRef.current = pileupTracks;
  }, [pileupTracks]);

  const {
    textMap,
    timing: pileupTiming,
    isDecoding: isPileupDecoding,
    loaded: pileupLoaded,
    loadError: pileupLoadError,
  } = usePileupDecode({
    stream: decodeStream,
    backend,
    audioBufferRef,
    tracksRef: pileupTracksRef,
    enabled: isPileup,
    decodeWindowSeconds: effectiveWindowSeconds,
    variant: pileupModel,
    filterWidth: 250,
    modelChoice,
    afc: pileupAfc === "on",
  });

  // Storia del testo di ogni stazione, nei riquadri a sinistra (IU6CWS 1.7.0).
  const pileupHistory = usePileupHistory(textMap, pileupTiming, pileupTracks, isPileup && stream !== null);

  const setSelectedAudioInput = (deviceId: string) => {
    _setSelectedAudioInput(deviceId);
    // senza Start si ricorda solo la scelta (2.0.0); in ascolto si cambia subito
    if (stream) getStream(deviceId);
  };

  // ---- Tre radio (IU6CWS 2.0.0): ognuna ricorda il suo CAT, le sue schede
  // audio e il suo keyer. Cambiando radio si salva quella attuale e si carica l'altra.
  type RadioProfile = {
    cat: CatConfig | null;
    audioIn: string;
    audioInLabel: string;
    audioOut: string;
    audioOutLabel: string;
    /** Keyer: porta, linea DTR/RTS e se era collegato (profili vecchi: assente). */
    keyer?: { port: string; line: "dtr" | "rts"; open: boolean };
  };
  const [radioProfiles, setRadioProfiles] = usePersistedState<(RadioProfile | null)[]>(
    "radio.profiles",
    [null, null, null],
    (v): v is (RadioProfile | null)[] => Array.isArray(v) && v.length === 3,
  );
  const [activeRadio, setActiveRadio] = usePersistedState<number>(
    "radio.active",
    0,
    (v): v is number => v === 0 || v === 1 || v === 2,
  );
  /** L'id di una scheda audio cambia a volte: se non c'è più, si cerca per nome. */
  const findDevice = (devices: MediaDeviceInfo[], id: string, label: string) =>
    devices.find((d) => d.deviceId === id)?.deviceId ??
    (label ? devices.find((d) => d.label === label)?.deviceId : undefined);
  const switchRadio = async (index: number) => {
    if (index === activeRadio) return;
    const bridge = catBridge();
    const liveCat = (await bridge?.getConfig()) ?? null;
    const keyerBridge = window.deepcw?.keyer;
    const current: RadioProfile = {
      // porta e linea del keyer aperto; se è chiuso, quelle impostate
      keyer: keyerStatus?.port
        ? { port: keyerStatus.port, line: keyerStatus.line, open: true }
        : { port: keyerSettings.portPath, line: keyerSettings.line, open: false },
      cat: liveCat ? { ...liveCat } : null,
      audioIn: selectedAudioInput,
      audioInLabel: audioInputDevices.find((d) => d.deviceId === selectedAudioInput)?.label ?? "",
      audioOut: selectedAudioOutput,
      audioOutLabel: audioOutputDevices.find((d) => d.deviceId === selectedAudioOutput)?.label ?? "",
    };
    const target = radioProfiles[index];
    setRadioProfiles((profiles) => {
      const next = [...profiles];
      next[activeRadio] = current;
      // radio mai usata: parte dalle impostazioni attuali, poi si cambiano
      if (!next[index]) next[index] = current;
      return next;
    });
    setActiveRadio(index);
    if (!target) return;
    // keyer: si chiude quello della radio che si lascia, prima del CAT (la
    // stessa porta non può servire a tutti e due)
    const keyer = target.keyer;
    if (keyerBridge && keyer && keyerStatus?.port) await keyerBridge.close();
    if (target.cat && bridge) await bridge.setConfig(target.cat);
    if (keyer) {
      keyerSettings.setPortPath(keyer.port);
      keyerSettings.setLine(keyer.line);
      if (keyerBridge && keyer.open && keyer.port) await keyerBridge.open(keyer.port, keyer.line);
    }
    const inId = findDevice(audioInputDevices, target.audioIn, target.audioInLabel);
    if (inId !== undefined && inId !== selectedAudioInput) {
      if (stream) setSelectedAudioInput(inId);
      else _setSelectedAudioInput(inId);
    }
    const outId = target.audioOut ? findDevice(audioOutputDevices, target.audioOut, target.audioOutLabel) : "";
    if (outId !== undefined) setSelectedAudioOutput(outId);
  };

  const refreshAudioDevices = async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const audioInputs = devices.filter(
      (device) => device.kind === "audioinput",
    );
    setAudioInputDevices(audioInputs);
    syncAudioOutputDevices(devices);
    return devices;
  };

  // Schede audio disponibili subito, anche prima di Start (2.0.0). Se il
  // sistema non dà ancora i nomi, un'apertura breve del microfono li sblocca.
  const refreshAudioDevicesRef = useRef(refreshAudioDevices);
  refreshAudioDevicesRef.current = refreshAudioDevices;
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    let cancelled = false;
    void (async () => {
      try {
        const devices = await refreshAudioDevicesRef.current();
        const unnamed = devices.some((d) => d.kind === "audioinput" && !d.label);
        if (unnamed && !cancelled) {
          const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
          probe.getTracks().forEach((track) => track.stop());
          if (!cancelled) await refreshAudioDevicesRef.current();
        }
      } catch {
        // permesso negato o nessuna scheda: l'elenco arriva con Start
      }
    })();
    const onChange = () => void refreshAudioDevicesRef.current();
    navigator.mediaDevices.addEventListener?.("devicechange", onChange);
    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener?.("devicechange", onChange);
    };
  }, []);

  const getStream = async (selectedAudioInput?: string) => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }

    const open = (deviceId?: string) =>
      navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          sampleRate: SAMPLE_RATE,
          channelCount: 1,
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false,
        },
      });

    let newStream: MediaStream;
    try {
      try {
        newStream = await open(selectedAudioInput);
      } catch (error) {
        // dispositivo salvato non più presente: riprova con quello predefinito
        const name = (error as DOMException)?.name;
        if (!selectedAudioInput || (name !== "OverconstrainedError" && name !== "NotFoundError")) throw error;
        newStream = await open(undefined);
      }
    } catch (error) {
      const name = (error as DOMException)?.name ?? "";
      const message = (error as Error)?.message ?? String(error);
      console.error("getUserMedia failed", name, message);
      setAudioError(
        name === "NotAllowedError" || name === "SecurityError"
          ? t.audioDenied
          : name === "NotReadableError" || name === "AbortError"
            ? t.audioBusy
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? t.audioNotFound
              : `${t.audioError}: ${name} ${message}`.trim(),
      );
      setStream(null);
      return;
    }

    setAudioError(null);
    setStream(newStream);
    await refreshAudioDevices();
  };

  const [audioError, setAudioError] = useState<string | null>(null);
  const loadError = isPileup
    ? (pileupDetectionLoadError ?? pileupLoadError)
    : isBenchmark
      ? null
      : (normalLoadError ?? streamingLoadError);
  const isLoading = isPileup
    ? !pileupLoaded || !pileupDetectionLoaded
    : isBenchmark
      ? false
      : !loaded;
  const isActive = isBenchmark
    ? false
    : isPileup
      ? isPileupDecoding || isPileupDetecting
      : isDecoding;
  const [fontSize, setFontSize] = usePersistedState<number>(
    "ui.transcriptFontSize",
    26,
    (value): value is number => hasMatchingOption(value, FONT_SIZE_OPTIONS),
  );
  const [scopeHeightSetting, setScopeHeightSetting] = usePersistedState<number>(
    "ui.scopeHeight",
    160,
    (value): value is number => hasMatchingOption(value, SCOPE_HEIGHT_OPTIONS),
  );
  const [sharpWaterfall, setSharpWaterfall] = usePersistedState<boolean>(
    "ui.sharpWaterfall",
    true,
    (value): value is boolean => typeof value === "boolean",
  );
  const [panelOpen, setPanelOpen] = usePersistedState<boolean>(
    "ui.panelOpen",
    true,
    (value): value is boolean => typeof value === "boolean",
  );
  // 2.0.0: con Impostazioni spento, le pagine si aprono dai pulsanti nella barra
  // in alto (un secondo clic sulla stessa pagina la chiude)
  const [quickOpen, setQuickOpen] = useState(false);
  const showPanel = panelOpen || quickOpen;
  const [uiLanguage, setUiLanguage] = usePersistedState<Language>(
    "ui.language",
    DEFAULT_LANGUAGE,
    (value): value is Language => hasMatchingOption(value, UI_LANGUAGE_OPTIONS),
  );
  const t = STRINGS[uiLanguage];
  const keyerAvailable = isKeyerAvailable();
  const keyerSettings = useKeyerSettings();
  const keyerStatus = useKeyerStatus();
  // 2.0.0: il keyer si riapre da solo all'avvio se era collegato quando hai chiuso l'app
  const [keyerWasOpen, setKeyerWasOpen] = usePersistedState<boolean>("keyer.wasOpen", false, (v): v is boolean => typeof v === "boolean");
  const keyerReopenRef = useRef(keyerWasOpen);
  useEffect(() => {
    if (keyerStatus) setKeyerWasOpen(Boolean(keyerStatus.port));
  }, [keyerStatus?.port, keyerStatus, setKeyerWasOpen]);
  useEffect(() => {
    const k = window.deepcw?.keyer;
    if (!k || !keyerReopenRef.current || !keyerSettings.portPath) return;
    keyerReopenRef.current = false;
    // un attimo dopo il CAT, che con l'IC-7300 usa la stessa porta
    const id = window.setTimeout(() => {
      void k.status().then((st) => {
        if (!st?.port) void k.open(keyerSettings.portPath, keyerSettings.line);
      });
    }, 2500);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [keyerCall, setKeyerCall] = useState("");
  // ---- IU6CWS 1.7.0: stazione, contest, rotore, aggiornamenti
  const dxTick = useDxData();
  const worked = useWorked();
  // Radio: CAT diretto se collegato, altrimenti il programma di log (1.9.0)
  const { rig: radio, cat: catState } = useRigInfo();
  // nomi delle tre radio per i pulsanti del pannello (2.0.0)
  const radioSlots: RadioSlot[] = radioProfiles.map((profile, index) => {
    const model = index === activeRadio ? catState?.model ?? profile?.cat?.model : profile?.cat?.model;
    const name = findModel(model)?.name.replace(/^(Yaesu|Icom|Kenwood|Elecraft) /, "") ?? "";
    return { name, used: index === activeRadio || Boolean(profile) };
  });
  const band = radio?.band ?? "";
  const logName = useLoggerName();
  const update = useUpdateCheck(station.updateCheck && keyerAvailable);
  const zeroBeat = useZeroBeat(radio, station, uiLanguage, Boolean(catState?.connected));
  useEffect(() => {
    document.documentElement.lang = uiLanguage;
    document.title = APP_NAME;
    window.deepcw?.setLanguage(uiLanguage);
  }, [uiLanguage]);
  useEffect(
    () =>
      window.deepcw?.onLanguage((next) => {
        if (next === "it" || next === "en") {
          setUiLanguage(next);
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [clearedUpToId, setClearedUpToId] = useState(-1);
  const [copied, setCopied] = useState(false);
  const { height: viewportHeight } = useViewportSize();
  // In Pile-up la barra di log e keyer sta sotto la cascata: la cascata si
  // accorcia della sua altezza, così i comandi restano sempre visibili.
  const { ref: pileupBarRef, height: pileupBarHeight } =
    useElementSize<HTMLDivElement>();

  // 2.0.0: il pile-up riempie la zona principale (sotto il pannello della radio,
  // accanto alla finestra del contest), non tutta la finestra
  const { ref: mainRef, height: mainHeight } = useElementSize<HTMLElement>();
  const scopeHeight = isPileup
    ? Math.max(
        240,
        (mainHeight || (viewportHeight || 800) - 72) -
          8 -
          (keyerAvailable ? Math.ceil(pileupBarHeight) + 8 : 0),
      )
    : scopeHeightSetting;
  // Testo corretto e a capo con l'ora (1.8.0)
  const transcriptSegments = useTranscriptSegments(streamingSegments, {
    correct: station.autoCorrect,
    lineBreaks: station.lineBreaks,
    scpOn: station.scpOn,
    myCall: keyerSettings.myCall,
    dxTick,
  });
  const visibleSegments = useMemo(() => {
    const visible = transcriptSegments.filter((segment) => segment.id > clearedUpToId);
    const first = visible.findIndex((segment) => segment.en?.text);
    // dopo "Cancella" anche la prima riga rimasta comincia con l'ora
    if (station.lineBreaks && first >= 0 && !visible[first].lineStart) {
      visible[first] = {
        ...visible[first],
        lineStart: { time: utcLabel(visible[first].wallTime), reason: "first" },
      };
    }
    return visible;
  }, [transcriptSegments, clearedUpToId, station.lineBreaks]);

  // Velocità e segnale della stazione agganciata (solo se il filtro è sulla stazione).
  // S/N misurato sull'audio della radio: dopo HamNoise il fondo è quasi zero
  // e il valore usciva gonfiato (55-60 dB). Serve un buffer a parte solo
  // quando anche il decoder riceve l'audio ripulito.
  const rawAudioBufferRef = useAudioProcessing(
    nrMode === "all" && mode !== "benchmark" ? stream : null,
    4,
  );
  // Pile-up: stesso S/N per ogni stazione, misurato sull'audio della radio
  const [pileupSnr, setPileupSnr] = useState<Record<number, number | null>>({});
  useEffect(() => {
    if (!isPileup || !stream) {
      setPileupSnr({});
      return;
    }
    const id = window.setInterval(() => {
      const ref = nrMode === "all" ? rawAudioBufferRef : audioBufferRef;
      const samples = ref.current.samples;
      const audio = samples.subarray(Math.max(0, samples.length - 3 * SAMPLE_RATE));
      const next: Record<number, number | null> = {};
      for (const track of pileupTracksRef.current) {
        const snr = measureToneSnr(audio, track.frequency, 20);
        next[track.id] = snr == null ? null : Math.round(snr);
      }
      setPileupSnr(next);
    }, 1500);
    return () => window.clearInterval(id);
  }, [isPileup, stream, nrMode, rawAudioBufferRef, audioBufferRef]);
  const meter = useSignalMeter({
    enabled: mode === "normal" && stream !== null && !searchingWholeBand,
    audioBufferRef: nrMode === "all" ? rawAudioBufferRef : audioBufferRef,
    filterFreq: decodeFilterFreq,
    filterWidth: decodeFilterWidth,
    segments: streamingSegments,
  });
  const replaySnapshot = useReplayBuffer(decodeStream, mode === "normal");

  // Velocità del keyer uguale a quella della stazione ascoltata.
  const setKeyerWpm = keyerSettings.setWpm;
  useEffect(() => {
    if (!station.followWpm || meter.wpm == null) return;
    const target = Math.min(45, Math.max(12, meter.wpm));
    setKeyerWpm((w) => (Math.abs(w - target) >= 1 ? target : w));
  }, [station.followWpm, meter.wpm, setKeyerWpm]);

  // Riempimento automatico: si guarda solo il testo arrivato dopo l'ultimo QSO
  // (o dopo che il nominativo è stato cancellato).
  const lastSegmentId = streamingSegments[streamingSegments.length - 1]?.id ?? 0;
  const lastSegmentIdRef = useRef(lastSegmentId);
  lastSegmentIdRef.current = lastSegmentId;
  const [fillAnchor, setFillAnchor] = useState(0);
  useEffect(() => {
    if (!keyerCall) setFillAnchor(lastSegmentIdRef.current);
  }, [keyerCall]);
  const fillText = useMemo(
    () =>
      transcriptSegments
        .filter((segment) => segment.id > fillAnchor)
        .map((segment) => segment.en?.text ?? "")
        .join(" "),
    [transcriptSegments, fillAnchor],
  );
  const autoFillOn = station.autoFill && mode === "normal" && keyerAvailable;
  useEffect(() => {
    if (!autoFillOn || keyerCall) return;
    const call = lastCallsign(fillText, keyerSettings.myCall);
    if (call) setKeyerCall(call);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFillOn, fillText]);
  const contest = useContest();
  // 2.0.1: Log e DX cluster anche in modalità QSO normale (senza contest)
  const qsoLog = useQsoLog();
  const [qsoDockOn, setQsoDockOn] = usePersistedState<boolean>("dock.normal", true, (v): v is boolean => typeof v === "boolean");
  const dockToggle = !contest.def && keyerAvailable;
  const cluster = useCluster(keyerSettings.myCall);
  // mappa del rotore: direzione della stazione che stai lavorando (2.0.0)
  const rotorHome = useMemo(() => locatorToLatLon(station.locator), [station.locator]);
  const rotorTarget = useMemo(() => {
    const c = keyerCall.toUpperCase();
    if (!rotorHome || c.length < 3 || !/\d/.test(c)) return null;
    const dx = lookupDxcc(c);
    if (!dx) return null;
    const p = bearingDistance(rotorHome, dx);
    return { call: c, bearing: p.bearing, km: p.km };
  }, [keyerCall, rotorHome]);
  const rotorProps = useMemo(
    () => ({ home: rotorHome, target: rotorTarget, config: { on: station.rotorOn, host: station.rotorHost, port: station.rotorPort } }),
    [rotorHome, rotorTarget, station.rotorOn, station.rotorHost, station.rotorPort],
  );
  const contestPrefill = contest.def && keyerCall ? expectedExchange(contest.def, contest.log, keyerCall) : "";
  // contest: il file ADIF nella cartella del contest si riscrive dopo ogni QSO
  const contestLogLen = contest.log.length;
  useEffect(() => {
    const def = contest.def;
    const bridge = window.deepcw?.contest;
    if (!def || !bridge || !contest.autoAdif || contestLogLen === 0) return;
    const call = keyerSettings.myCall || "NOCALL";
    void bridge.saveText(`${contestFileBase(def, contest.log, call)}.adi`, toAdif(def, contest.log, call, "2.0.1"), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contestLogLen, contest.def, contest.autoAdif]);
  const exchange = useMemo(() => {
    if (!autoFillOn || !keyerCall) return null;
    const base = lastExchange(fillText, keyerCall, { rst: keyerSettings.rst, nr: String(keyerSettings.nr) });
    if (!contest.def) return base;
    // in gara: lo scambio ricevuto si legge secondo il contest (zona, età, provincia...)
    const got = parseReceived(contest.def, fillText, keyerCall, keyerSettings.myCall);
    if (!got && !base) return null;
    return { rst: base?.rst ?? "", nr: got };
  }, [autoFillOn, fillText, keyerCall, keyerSettings.rst, keyerSettings.nr, keyerSettings.myCall, contest.def]);
  const suggestRev = useRef(0);
  const suggest = useMemo(
    () => (exchange ? { ...exchange, rev: ++suggestRev.current } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exchange?.rst, exchange?.nr],
  );
  const onLogged = useCallback(() => setFillAnchor(lastSegmentIdRef.current), []);

  // Perché il testo è andato a capo (suggerimento sull'ora)
  const lineTitles = useCallback(
    (reason: LineStartReason, detail?: string) => {
      const label =
        reason === "station" ? t.lineStation : reason === "pause" ? t.linePause : reason === "retune" ? t.lineRetune : undefined;
      return label && detail ? `${label}: ${detail}` : label;
    },
    [t],
  );

  // Nominativi nel testo: sconosciuti all'SCP (tratteggiati) o già collegati (barrati).
  const callsignInfo = useMemo(
    () => callsignInfoFor(station, band, uiLanguage),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [station.scpOn, band, uiLanguage, dxTick, worked],
  );

  // Doppio clic sul waterfall: la radio va sulla stazione cliccata e il filtro sul tono CW.
  const onWaterfallDoubleClick = useCallback(
    (audioHz: number) => {
      void zeroBeat.qsy(audioHz).then((ok) => {
        if (ok && mode === "normal") tuneManually(station.cwPitch);
      });
    },
    [zeroBeat, mode, tuneManually, station.cwPitch],
  );
  // Pile-up (2.0.0): battimento zero sulla stazione scelta e nominativo nel campo
  const pileupZeroBeat = useCallback(
    (audioHz: number, call?: string) => {
      if (call && keyerAvailable) setKeyerCall(call);
      void zeroBeat.qsy(audioHz);
    },
    [zeroBeat, keyerAvailable],
  );
  const transcriptText = transcriptPlainText(visibleSegments);

  const fontIndex = FONT_SIZE_OPTIONS.indexOf(
    fontSize as (typeof FONT_SIZE_OPTIONS)[number],
  );
  const stepFont = (delta: number) => {
    const next = FONT_SIZE_OPTIONS[fontIndex + delta];
    if (next !== undefined) {
      setFontSize(next);
    }
  };
  const pileupFontIndex = PILEUP_FONT_SIZE_OPTIONS.indexOf(
    pileupFontSize as (typeof PILEUP_FONT_SIZE_OPTIONS)[number],
  );
  const stepPileupFont = (delta: number) => {
    const next = PILEUP_FONT_SIZE_OPTIONS[pileupFontIndex + delta];
    if (next !== undefined) {
      setPileupFontSize(next);
    }
  };

  const copyTranscript = async () => {
    if (!transcriptText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(transcriptText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error("Copy failed.", error);
    }
  };

  const clearTranscript = () => {
    const last = streamingSegments[streamingSegments.length - 1];
    if (last) {
      setClearedUpToId(last.id);
    }
  };

  const toggleRun = () => {
    if (isActive || stream) {
      stream?.getTracks().forEach((track) => track.stop());
      setStream(null);
    } else {
      void getStream(selectedAudioInput ?? undefined);
    }
  };

  const statusText = audioError
    ? audioError
    : loadError
    ? loadError
    : isLoading
      ? t.loadingModel
      : stream
        ? nrMode === "off"
          ? t.listening
          : nrMode === "all"
            ? t.listeningNrAll
            : t.listeningNrListen
        : t.idle;

  // ---- 1.9.0: tema, schede, colori cascata, guida, comandi, registro ----
  const [appTheme, setAppTheme] = usePersistedState<AppTheme>("ui.theme", "night", isAppTheme);
  const [waterfallScheme, setWaterfallScheme] = usePersistedState<WaterfallScheme>("ui.waterfallScheme", "classic", isScheme);
  const [panelWidth, setPanelWidth] = usePersistedState<number>("ui.panelWidth", 360, isPanelWidth);
  const [settingsTab, setSettingsTab] = usePersistedState<SettingsTab>(
    "ui.settingsTab",
    "station",
    (v): v is SettingsTab => hasMatchingOption(v, SETTINGS_TABS),
  );
  const [confidenceStyle, setConfidenceStyle] = usePersistedState<"dim" | "color">(
    "decoder.confidenceStyle",
    "dim",
    (v): v is "dim" | "color" => v === "dim" || v === "color",
  );
  const [sessionSave, setSessionSave] = usePersistedState<boolean>("decoder.sessionLog", true, (v): v is boolean => typeof v === "boolean");
  const [wizardDone, setWizardDone] = usePersistedState<boolean>("app.wizardDone", false, (v): v is boolean => typeof v === "boolean");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const { setColorScheme } = useMantineColorScheme();

  // tema: variabili CSS su <html>; il tema chiaro passa anche Mantine in "light"
  useEffect(() => {
    document.documentElement.dataset.theme = appTheme;
    setColorScheme(appTheme === "day" ? "light" : "dark");
  }, [appTheme, setColorScheme]);

  // procedura guidata al primo avvio
  useEffect(() => {
    if (!wizardDone) setWizardOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const schemeLabel = (sc: WaterfallScheme) =>
    sc === "amber" ? t.schemeAmber : sc === "green" ? t.schemeGreen : sc === "viridis" ? t.schemeViridis : sc === "gray" ? t.schemeGray : t.schemeClassic;

  // trascinando i bordi del filtro: la larghezza più vicina fra quelle disponibili
  const snapWidth = useCallback(
    (hz: number) => {
      const best = FILTER_WIDTH_OPTIONS.reduce((a, b) => (Math.abs(Math.log(b / hz)) < Math.abs(Math.log(a / hz)) ? b : a));
      setFilterWidth((w) => (w === best ? w : best));
    },
    [setFilterWidth],
  );

  // nominativo sul filtro: l'ultimo decodificato negli ultimi segmenti
  const bandCall = useMemo(() => {
    const recent = visibleSegments
      .slice(-6)
      .map((segment) => segment.en?.text ?? "")
      .join(" ");
    return lastCallsign(recent, keyerSettings.myCall);
  }, [visibleSegments, keyerSettings.myCall]);

  // registro delle sessioni
  useSessionLog(visibleSegments, radio, sessionSave && mode === "normal", Boolean(stream));

  const mod = IS_MAC ? "⌘" : "Ctrl+";
  const tabLabel: Record<SettingsTab, string> = {
    audio: t.tabAudio,
    contest: t.tabContest,
    decoder: t.tabDecoder,
    radio: t.tabRadio,
    keyer: t.tabKeyer,
    station: t.tabStation,
    appearance: t.tabAppearance,
  };
  const commands: Command[] = [
    { id: "start", label: t.cmdStart, keys: `${mod}E`, run: toggleRun },
    { id: "normal", label: t.cmdNormal, keys: `${mod}1`, run: () => setMode("normal") },
    { id: "pileup", label: t.cmdPileup, keys: `${mod}2`, run: () => setMode("pileup") },
    { id: "nr-off", label: t.cmdNrOff, group: "HamNoise", run: () => setNrMode("off") },
    { id: "nr-listen", label: t.cmdNrListen, group: "HamNoise", run: () => setNrMode("listen") },
    { id: "nr-all", label: t.cmdNrAll, group: "HamNoise", run: () => setNrMode("all") },
    { id: "settings", label: t.cmdSettings, keys: `${mod},`, run: () => setPanelOpen(!panelOpen) },
    ...SETTINGS_TABS.filter((tab) => tab !== "audio" && (keyerAvailable || (tab !== "keyer" && tab !== "station" && tab !== "contest"))).map((tab) => ({
      id: `tab-${tab}`,
      label: t.cmdSettingsTab.replace("{T}", tabLabel[tab]),
      group: t.settings,
      run: () => {
        setSettingsTab(tab);
        setPanelOpen(true);
      },
    })),
    ...(zeroBeat.available
      ? [{ id: "zerobeat", label: t.cmdZeroBeat, keys: `${mod}J`, run: () => onWaterfallDoubleClick(decodeFilterFreq) }]
      : []),
    { id: "lock", label: t.cmdLockTone, run: () => setAfcMode(afcMode === "on" ? "off" : "on") },
    { id: "copy", label: t.cmdCopy, run: () => void copyTranscript() },
    { id: "clear", label: t.cmdClear, run: clearTranscript },
    ...APP_THEMES.map((th) => ({ id: `theme-${th}`, label: t.cmdTheme.replace("{T}", themeLabel(t, th)), group: t.theme, run: () => setAppTheme(th) })),
    ...WATERFALL_SCHEMES.map((sc) => ({
      id: `scheme-${sc}`,
      label: t.cmdScheme.replace("{T}", schemeLabel(sc)),
      group: t.waterfallColors,
      run: () => setWaterfallScheme(sc),
    })),
    { id: "wf-style", label: t.cmdWaterfallStyle, run: () => setSharpWaterfall(!sharpWaterfall) },
    ...FILTER_WIDTH_OPTIONS.map((w) => ({ id: `bw-${w}`, label: t.cmdBandwidth.replace("{T}", `${w} Hz`), group: t.bandwidth, run: () => setFilterWidth(w) })),
    ...DECODE_WINDOW_OPTIONS.map((sec) => ({ id: `win-${sec}`, label: t.cmdWindow.replace("{T}", `${sec} s`), group: t.window, run: () => setDecodeWindowSeconds(sec) })),
    ...(sessionBridge() ? [{ id: "sessions", label: t.cmdSessions, run: () => setSessionsOpen(true) }] : []),
    { id: "wizard", label: t.cmdWizard, run: () => setWizardOpen(true) },
    ...(dockToggle ? [{ id: "qso-dock", label: qsoDockOn ? t.qdHide : t.qdShow, keys: `${mod}D`, run: () => setQsoDockOn(!qsoDockOn) }] : []),
  ];

  // scorciatoie da tastiera (⌘ su Mac, Ctrl su Windows)
  const shortcutRef = useRef<Record<string, () => void>>({});
  shortcutRef.current = {
    k: () => setPaletteOpen((o) => !o),
    ",": () => setPanelOpen(!panelOpen),
    "1": () => setMode("normal"),
    "2": () => setMode("pileup"),
    e: toggleRun,
    d: () => {
      if (dockToggle) setQsoDockOn((on) => !on);
    },
    j: () => {
      if (zeroBeat.available && !searchingWholeBand) onWaterfallDoubleClick(decodeFilterFreq);
    },
  };
  // Esc chiude la pagina aperta dalla barra in alto
  useEffect(() => {
    if (!quickOpen) return;
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickOpen(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [quickOpen]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const modifier = IS_MAC ? event.metaKey : event.ctrlKey;
      if (!modifier || event.altKey || event.shiftKey) return;
      const action = shortcutRef.current[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const settingsTabs: { id: SettingsTab; label: string; icon: string }[] = [
    ...(keyerAvailable ? [{ id: "station" as const, label: t.tabStation, icon: "⌖" }] : []),
    { id: "decoder", label: t.tabDecoder, icon: "≋" },
    ...(keyerAvailable ? [{ id: "contest" as const, label: t.tabContest, icon: "🏆" }] : []),
    { id: "radio", label: t.tabRadio, icon: "📻" },
    ...(keyerAvailable ? [{ id: "keyer" as const, label: t.tabKeyer, icon: "⌨" }] : []),
    { id: "appearance", label: t.tabAppearance, icon: "◐" },
  ];
  // la vecchia scheda Audio ora è dentro Radio
  const wantedTab = settingsTab === "audio" ? "radio" : settingsTab;
  const activeTab: SettingsTab = settingsTabs.some((tab) => tab.id === wantedTab) ? wantedTab : settingsTabs[0].id;

  // larghezza del pannello: si trascina il bordo sinistro (doppio clic = larghezza normale)
  const startPanelResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startW = panelWidth;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add("panel-resizing");
    const move = (e: PointerEvent) => {
      const w = Math.round(startW + (startX - e.clientX));
      setPanelWidth(Math.min(PANEL_MAX, Math.max(PANEL_MIN, Math.min(w, window.innerWidth - 420))));
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      document.body.classList.remove("panel-resizing");
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  };

  const controlPanel = (
    <aside className="panel panel-tabs" aria-label={t.settings} style={{ width: panelWidth }}>
      <div
        className="panel-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label={t.panelResize}
        title={t.panelResize}
        onPointerDown={startPanelResize}
        onDoubleClick={() => setPanelWidth(360)}
      />
      {/* le pagine ora stanno nella barra in alto; qui resta solo il titolo della pagina */}
      {!panelOpen && (
        <div className="panel-title">
          <span className="tab-icon" aria-hidden="true">{settingsTabs.find((x) => x.id === activeTab)?.icon}</span>
          {settingsTabs.find((x) => x.id === activeTab)?.label}
          <button type="button" className="panel-title-close" onClick={() => setQuickOpen(false)} title={t.close}>
            ✕
          </button>
        </div>
      )}
      <nav className={`tabs${panelOpen ? "" : " tabs-hidden"}`} role="tablist" aria-label={t.settings}>
        {settingsTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab${activeTab === tab.id ? " tab-on" : ""}`}
            onClick={() => setSettingsTab(tab.id)}
          >
            <span className="tab-icon" aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </nav>
      <div className="panel-col">
        {activeTab === "decoder" && (
          <>
        <section className="panel-group">
          <h2>{t.decoder}</h2>
          <div className="panel-row">
            <NativeSelect
              label={t.mode}
              style={{ flex: 1 }}
              data={[
                { value: "normal", label: t.modeNormal },
                { value: "pileup", label: "Pileup" },
                { value: "benchmark", label: "Benchmark" },
              ]}
              value={mode}
              onChange={(event) => {
                const next = parseStringOption(
                  event.currentTarget.value,
                  MODE_OPTIONS,
                );
                if (next !== undefined) {
                  setMode(next);
                }
              }}
            />
            {!isBenchmark && (
              <NativeSelect
                label={t.engine}
                w={110}
                data={INFERENCE_BACKEND_OPTIONS}
                value={backend}
                onChange={(event) => {
                  const next = parseStringOption(
                    event.currentTarget.value,
                    BACKEND_OPTIONS,
                  );
                  if (next !== undefined) {
                    setBackend(next);
                  }
                }}
              />
            )}
          </div>
          {!isBenchmark && (
            <div className="panel-row">
              <NativeSelect
                label={isPileup ? t.pileupSpan : t.bandwidth}
                style={{ flex: 1 }}
                data={(isPileup ? PILEUP_SPAN_OPTIONS : FILTER_WIDTH_OPTIONS).map((width) => ({
                  value: width.toString(),
                  label: isPileup && width >= PILEUP_MAX_FREQ_HZ - PILEUP_MIN_FREQ_HZ ? t.pileupSpanAll : `${width} Hz`,
                }))}
                value={(isPileup ? pileupSpan : filterWidth).toString()}
                onChange={(event) => {
                  if (isPileup) {
                    const v = Number(event.currentTarget.value);
                    if ((PILEUP_SPAN_OPTIONS as readonly number[]).includes(v)) setPileupSpan(v);
                    return;
                  }
                  const next = parseNumberOption(
                    event.currentTarget.value,
                    FILTER_WIDTH_OPTIONS,
                  );
                  if (next !== undefined) {
                    setFilterWidth(next);
                  }
                }}
              />
              <NativeSelect
                label={t.window}
                w={110}
                data={(isPileup
                  ? PILEUP_WINDOW_OPTIONS
                  : DECODE_WINDOW_OPTIONS
                ).map((seconds) => ({
                  value: seconds.toString(),
                  label: `${seconds} s`,
                }))}
                value={(isPileup
                  ? pileupWindowSeconds
                  : decodeWindowSeconds
                ).toString()}
                onChange={(event) => {
                  if (isPileup) {
                    const next = parseNumberOption(
                      event.currentTarget.value,
                      PILEUP_WINDOW_OPTIONS,
                    );
                    if (next !== undefined) {
                      setPileupWindowSeconds(next);
                    }
                    return;
                  }
                  const next = parseNumberOption(
                    event.currentTarget.value,
                    DECODE_WINDOW_OPTIONS,
                  );
                  if (next !== undefined) {
                    setDecodeWindowSeconds(next);
                  }
                }}
              />
            </div>
          )}
          {!isBenchmark && (
            <div className="panel-row">
              <NativeSelect
                label={t.decoderModel}
                style={{ flex: 1 }}
                data={[
                  ...(isPileup ? [{ value: "narrow", label: t.modelPileupFast }] : []),
                  { value: "original", label: t.modelOriginal },
                  { value: "contest", label: t.modelContest },
                ]}
                value={isPileup && pileupModel === "narrow" ? "narrow" : modelChoice}
                onChange={(event) => {
                  if (isPileup) {
                    if (event.currentTarget.value === "narrow") {
                      setPileupModel("narrow");
                      return;
                    }
                    setPileupModel("standard");
                  }
                  const next = parseStringOption(
                    event.currentTarget.value,
                    MODEL_CHOICE_OPTIONS,
                  );
                  if (next !== undefined) {
                    setModelChoice(next);
                  }
                }}
              />
            </div>
          )}
          {!isBenchmark && (
            <div className="panel-row">
              <NativeSelect
                label={t.afc}
                style={{ flex: 1 }}
                data={[
                  { value: "on", label: isPileup ? t.afcPileupOn : t.afcOn },
                  { value: "off", label: isPileup ? t.afcPileupOff : t.afcOff },
                ]}
                value={isPileup ? pileupAfc : afcMode}
                onChange={(event) => {
                  const next = parseStringOption(
                    event.currentTarget.value,
                    AFC_OPTIONS,
                  );
                  if (next !== undefined) {
                    if (isPileup) setPileupAfc(next);
                    else setAfcMode(next);
                  }
                }}
              />
            </div>
          )}
          {!isBenchmark && (
            <p className="panel-hint">
              {isPileup ? t.pileupHint : t.waterfallHint}
            </p>
          )}
          {sessionBridge() && (
            <>
              <label className="station-toggle">
                <input
                  type="checkbox"
                  checked={sessionSave}
                  onChange={(event) => setSessionSave(event.currentTarget.checked)}
                />
                <span>{t.sessionsSave}</span>
              </label>
              <p className="panel-hint">{t.sessionsHint}</p>
              <button type="button" className="ghost panel-wide-btn" onClick={() => setSessionsOpen(true)}>
                {t.sessionsOpen}
              </button>
            </>
          )}
        </section>
          </>
        )}
        {activeTab === "radio" && (
          <>
            {catBridge() && <CatSettingsPanel language={uiLanguage} state={catState} logName={logName} />}
        <section className="panel-group">
          <h2>{t.audio}</h2>
          <NativeSelect
            label={t.input}
            data={audioInputDevices.map((device, index) => ({
              value: device.deviceId,
              label: device.label || `${t.device} ${index + 1}`,
            }))}
            value={selectedAudioInput}
            onChange={(event) =>
              setSelectedAudioInput(event.currentTarget.value)
            }
          />
          {isPassthroughSupported && (
            <NativeSelect
              label={t.monitorOutput}
              data={[
                { value: "", label: t.monitorNone },
                ...audioOutputDevices.map((device, index) => ({
                  value: device.deviceId,
                  label: device.label || `${t.device} ${index + 1}`,
                })),
              ]}
              value={selectedAudioOutput}
              onChange={(event) =>
                setSelectedAudioOutput(event.currentTarget.value)
              }
            />
          )}
        </section>
        <section className="panel-group">
          <h2>{t.noiseReduction}</h2>
          <div className="panel-row">
            <NativeSelect
              label="HamNoise"
              style={{ flex: 1 }}
              data={[
                { value: "off", label: t.nrOff },
                { value: "listen", label: t.nrListen },
                { value: "all", label: t.nrAll },
              ]}
              value={nrMode}
              onChange={(event) => {
                const next = parseStringOption(
                  event.currentTarget.value,
                  NR_MODE_OPTIONS,
                );
                if (next !== undefined) {
                  setNrMode(next);
                }
              }}
            />
            <NativeSelect
              label={t.strength}
              w={96}
              data={NR_LEVEL_OPTIONS.map((level) => ({
                value: level.toString(),
                label: `${level}%`,
              }))}
              value={nrLevel.toString()}
              onChange={(event) => {
                const next = parseNumberOption(
                  event.currentTarget.value,
                  NR_LEVEL_OPTIONS,
                );
                if (next !== undefined) {
                  setNrLevel(next);
                }
              }}
              disabled={nrMode === "off"}
            />
          </div>
        </section>
          </>
        )}
        {activeTab === "contest" && keyerAvailable && (
          <ContestSettingsPanel language={uiLanguage} contest={contest} keyer={keyerSettings} cluster={cluster} grid={station.locator} />
        )}
        {activeTab === "keyer" && keyerAvailable && (
          <KeyerSettingsPanel language={uiLanguage} settings={keyerSettings} status={keyerStatus} contest={contest} />
        )}
        {activeTab === "station" && keyerAvailable && (
          <>
            <StationSettingsPanel
              language={uiLanguage}
              station={station}
              logName={logName}
              myCall={keyerSettings.myCall}
              setMyCall={keyerSettings.setMyCall}
            />
            <LoggerSettingsPanel language={uiLanguage} myCall={keyerSettings.myCall} />
            <QsoLogSettingsPanel language={uiLanguage} logName={logName} />
            <OnlineSettingsPanel language={uiLanguage} />
          </>
        )}
        {activeTab === "appearance" && (
          <>
        <section className="panel-group">
          <h2>{t.appearance}</h2>
          <NativeSelect
            label={t.language}
            data={[
              { value: "it", label: "Italiano" },
              { value: "en", label: "English" },
            ]}
            value={uiLanguage}
            onChange={(event) => {
              const next = parseStringOption(
                event.currentTarget.value,
                UI_LANGUAGE_OPTIONS,
              );
              if (next !== undefined) {
                setUiLanguage(next);
              }
            }}
          />
          <NativeSelect
            label={t.theme}
            data={APP_THEMES.map((th) => ({ value: th, label: themeLabel(t, th) }))}
            value={appTheme}
            onChange={(event) => setAppTheme(event.currentTarget.value as AppTheme)}
          />
          {!isBenchmark && (
            <NativeSelect
              label={t.waterfallHeight}
              disabled={isPileup}
              data={[
                { value: "96", label: t.low },
                { value: "160", label: t.medium },
                { value: "256", label: t.high },
              ]}
              value={scopeHeightSetting.toString()}
              onChange={(event) => {
                const next = parseNumberOption(
                  event.currentTarget.value,
                  SCOPE_HEIGHT_OPTIONS,
                );
                if (next !== undefined) {
                  setScopeHeightSetting(next);
                }
              }}
            />
          )}
          {!isBenchmark && (
            <NativeSelect
              label={t.waterfallStyle}
              data={[
                { value: "sharp", label: t.waterfallSharp },
                { value: "classic", label: t.waterfallClassic },
              ]}
              value={sharpWaterfall ? "sharp" : "classic"}
              onChange={(event) => setSharpWaterfall(event.currentTarget.value === "sharp")}
            />
          )}
          {!isBenchmark && (
            <NativeSelect
              label={t.waterfallColors}
              data={WATERFALL_SCHEMES.map((sc) => ({ value: sc, label: schemeLabel(sc) }))}
              value={waterfallScheme}
              onChange={(event) => setWaterfallScheme(event.currentTarget.value as WaterfallScheme)}
            />
          )}
          {!isBenchmark && (
            <NativeSelect
              label={t.confidenceStyle}
              data={[
                { value: "dim", label: t.confDim },
                { value: "color", label: t.confColor },
              ]}
              value={confidenceStyle}
              onChange={(event) => setConfidenceStyle(event.currentTarget.value === "color" ? "color" : "dim")}
            />
          )}
          {!isBenchmark && (
            <div className="panel-field">
              <span className="panel-label">
                {t.decodedText} ({isPileup ? "Pile-up" : t.modeNormalShort})
              </span>
              {isPileup ? (
                <TextStyleControls
                  language={uiLanguage}
                  onSmaller={() => stepPileupFont(-1)}
                  onLarger={() => stepPileupFont(1)}
                  canSmaller={pileupFontIndex > 0}
                  canLarger={
                    pileupFontIndex < PILEUP_FONT_SIZE_OPTIONS.length - 1
                  }
                  color={pileupTextColor}
                  setColor={setPileupTextColor}
                />
              ) : (
                <TextStyleControls
                  language={uiLanguage}
                  onSmaller={() => stepFont(-1)}
                  onLarger={() => stepFont(1)}
                  canSmaller={fontIndex > 0}
                  canLarger={fontIndex < FONT_SIZE_OPTIONS.length - 1}
                  color={normalTextColor}
                  setColor={setNormalTextColor}
                />
              )}
            </div>
          )}
          <button type="button" className="ghost panel-wide-btn" onClick={() => setWizardOpen(true)}>
            {t.wizardAgain}
          </button>
        </section>
            <p className="panel-credit">
              {t.credit}{" "}
              <a href="https://github.com/e04/" target="_blank" rel="noreferrer">
                e04
              </a>{" "}
              (MIT)
            </p>
          </>
        )}
      </div>
    </aside>
  );

  const strip = stream && !isPileup && (
    <div className="strip">
      <div className="strip-item" title={afcMode === "on" ? t.lockToneOff : t.lockToneOn}>
        <span className="strip-caption">{t.tone}</span>
        <span className="strip-value">{searchingWholeBand ? t.searching : `${Math.round(decodeFilterFreq)} Hz`}</span>
        <button
          type="button"
          className={`ghost ghost-square strip-lock${afcMode === "off" ? " ghost-on" : ""}`}
          onClick={() => setAfcMode(afcMode === "on" ? "off" : "on")}
          aria-pressed={afcMode === "off"}
          aria-label={t.lockTone}
        >
          {afcMode === "off" ? "🔒" : "🔓"}
        </button>
      </div>
      <div className="strip-item">
        <span className="strip-caption">WPM</span>
        <span className="strip-value">{meter.wpm ?? "--"}</span>
      </div>
      <div className="strip-item strip-snr" title={`${t.meterSnr} ${meter.snrDb ?? "--"} dB`}>
        <span className="strip-caption">{t.meterSnr}</span>
        <span className="snr-bar">
          <span
            className={`snr-fill${(meter.snrDb ?? 0) < 10 ? " snr-low" : (meter.snrDb ?? 0) < 20 ? " snr-mid" : ""}`}
            style={{ width: `${Math.min(100, ((meter.snrDb ?? 0) / 40) * 100)}%` }}
          />
        </span>
        <span className="strip-value">{meter.snrDb ?? "--"} dB</span>
      </div>
      {zeroBeat.available && (
        <button
          type="button"
          className="ghost"
          onClick={() => onWaterfallDoubleClick(decodeFilterFreq)}
          disabled={searchingWholeBand || !radio}
          title={catState?.connected ? "CAT" : withLogName(t.qsyHint, logName)}
        >
          {t.zeroBeat}
        </button>
      )}
      <ReplayControls
        language={uiLanguage}
        snapshot={replaySnapshot}
        filterFreq={searchingWholeBand ? null : decodeFilterFreq}
        filterWidth={decodeFilterWidth}
        backend={backend}
        outputDeviceId={selectedAudioOutput}
        renderText={(text) =>
          renderStyledText(
            text,
            undefined,
            {
              highlight: true,
              onClick: keyerAvailable ? setKeyerCall : undefined,
              info: callsignInfo,
            },
            "redecode",
          )
        }
      />
      <span className="copy-spacer" />
      <button type="button" className="ghost" onClick={() => void copyTranscript()} disabled={!transcriptText}>
        {copied ? t.copied : t.copyText}
      </button>
      <button type="button" className="ghost" onClick={clearTranscript} disabled={!transcriptText}>
        {t.clear}
      </button>
    </div>
  );

  const quickChips = !isPileup && (
    <>
      <label className="chip" title={t.bandwidth}>
        <span>{t.bandwidth}</span>
        <select
          value={filterWidth.toString()}
          onChange={(event) => {
            const next = parseNumberOption(event.currentTarget.value, FILTER_WIDTH_OPTIONS);
            if (next !== undefined) setFilterWidth(next);
          }}
        >
          {FILTER_WIDTH_OPTIONS.map((w) => (
            <option key={w} value={w}>
              {w} Hz
            </option>
          ))}
        </select>
      </label>
      <label className="chip" title={t.window}>
        <span>{t.window}</span>
        <select
          value={decodeWindowSeconds.toString()}
          onChange={(event) => {
            const next = parseNumberOption(event.currentTarget.value, DECODE_WINDOW_OPTIONS);
            if (next !== undefined) setDecodeWindowSeconds(next);
          }}
        >
          {DECODE_WINDOW_OPTIONS.map((sec) => (
            <option key={sec} value={sec}>
              {sec} s
            </option>
          ))}
        </select>
      </label>
      <label className="chip" title={t.waterfallColors}>
        <span>{t.waterfallColors}</span>
        <select value={waterfallScheme} onChange={(event) => setWaterfallScheme(event.currentTarget.value as WaterfallScheme)}>
          {WATERFALL_SCHEMES.map((sc) => (
            <option key={sc} value={sc}>
              {schemeLabel(sc)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={`chip chip-btn${sharpWaterfall ? " chip-on" : ""}`}
        onClick={() => setSharpWaterfall(!sharpWaterfall)}
        title={t.waterfallStyle}
      >
        {sharpWaterfall ? t.waterfallSharp : t.waterfallClassic}
      </button>
    </>
  );

  return (
    <div className={`shell${IS_MAC ? " shell-mac" : ""}`}>
      <TopBar
        language={uiLanguage}
        appName={APP_NAME}
        isMac={IS_MAC}
        running={Boolean(stream)}
        runDisabled={isLoading}
        onToggleRun={toggleRun}
        showRun={!isBenchmark}
        mode={mode}
        setMode={setMode}
        // con il CAT collegato frequenza e S-meter stanno nel pannello radio
        rig={catState?.connected ? null : radio}
        logName={logName}
        hasRadioSource={Boolean(catBridge() || keyerAvailable) && !catState?.connected}
        nrMode={nrMode}
        setNrMode={setNrMode}
        dock={dockToggle && mode !== "benchmark" ? { on: qsoDockOn, toggle: () => setQsoDockOn(!qsoDockOn) } : undefined}
        status={{
          text: statusText,
          kind: audioError || loadError ? "error" : stream ? "live" : "idle",
        }}
        progress={
          !isBenchmark && isLoading && !loadError ? (
            <div className="bar-progress">
              <LoadProgressBars progress={loadProgress} />
            </div>
          ) : null
        }
        notices={
          <>
            {update && (
              <a className="update-chip" href={update.url} target="_blank" rel="noreferrer">
                {t.updateAvailable.replace("{V}", update.version)} ↗
              </a>
            )}
            {zeroBeat.message && (
              <span className={`keyer-logstate keyer-logstate-${zeroBeat.message.ok ? "ok" : "error"}`}>
                {zeroBeat.message.text}
              </span>
            )}
          </>
        }
        panelOpen={panelOpen}
        togglePanel={() => {
          setQuickOpen(false);
          setPanelOpen(!panelOpen);
        }}
        openPalette={() => setPaletteOpen(true)}
        tabs={panelOpen ? undefined : settingsTabs}
        activeTab={quickOpen ? activeTab : undefined}
        onTab={(id) => {
          if (quickOpen && activeTab === id) {
            setQuickOpen(false);
            return;
          }
          setSettingsTab(id as SettingsTab);
          setQuickOpen(true);
        }}
      />

      <UpdateBanner language={uiLanguage} update={update} />

      {!isBenchmark && catBridge() && (
        <RadioPanel
          language={uiLanguage}
          cat={catState}
          myCall={keyerSettings.myCall}
          radios={radioSlots}
          activeRadio={activeRadio}
          onRadio={(i) => void switchRadio(i)}
          rotor={rotorProps}
          onSetup={() => {
            setSettingsTab("radio");
            setPanelOpen(true);
          }}
        />
      )}

      <div className="body">
        <main className="main" ref={mainRef}>
          {isBenchmark ? (
            <div className="benchmark">
              <BenchmarkPanel />
            </div>
          ) : (
            <>
              <section className="scope">
                <div className="scope-canvas">
                  {stream ? (
                    <Scope
                      stream={decodeStream ?? stream}
                      setFilterFreq={tuneManually}
                      filterFreq={isPileup ? null : decodeFilterFreq}
                      filterWidth={decodeFilterWidth}
                      decodeWindowSeconds={effectiveWindowSeconds}
                      disableInteraction={isPileup}
                      height={scopeHeight}
                      brightness={isPileup ? 0.75 : 1}
                      maxDevicePixelRatio={isPileup ? 1.25 : undefined}
                      onDoubleClickFreq={zeroBeat.available ? onWaterfallDoubleClick : undefined}
                      sharp={sharpWaterfall}
                      scheme={waterfallScheme}
                      onWidthDrag={searchingWholeBand ? undefined : snapWidth}
                      bandLabel={searchingWholeBand ? undefined : bandCall ?? undefined}
                      overlay={quickChips || undefined}
                      showScale={!isPileup}
                      {...(isPileup && {
                        minFreqHz: pileupRange.min,
                        maxFreqHz: pileupRange.max,
                      })}
                    />
                  ) : (
                    <div className="scope-idle" style={{ height: `${scopeHeight}px` }} aria-hidden="true">
                      <span className="scope-idle-wave">· · · — — — · · ·</span>
                    </div>
                  )}
                  {isPileup && stream && (
                    <PileupOverlay
                      onZeroBeat={zeroBeat.available ? pileupZeroBeat : undefined}
                      tracks={pileupTracks}
                      textMap={textMap}
                      isDecoding={isPileupDecoding}
                      decodeWindowSeconds={effectiveWindowSeconds}
                      minFreqHz={pileupRange.min}
                      maxFreqHz={pileupRange.max}
                      fontSize={pileupFontSize}
                      textColor={textColorValue(pileupTextColor)}
                      history={pileupHistory}
                      snrOverride={pileupSnr}
                      onCallsignClick={keyerAvailable ? setKeyerCall : undefined}
                      callsignInfo={callsignInfo}
                    />
                  )}
                </div>
                {!isPileup && (
                  <DecodeDisplay
                    text={currentText}
                    isDecoding={isDecoding}
                    decodeWindowSeconds={decodeWindowSeconds}
                    animationTick={currentTextTick}
                    animationVersion={currentTextVersion}
                    backgroundColor="var(--ink-deep)"
                    height={34}
                    fontSize={19}
                  />
                )}
                {strip}
              </section>

              {isPileup && keyerAvailable && (
                <div ref={pileupBarRef} className="pileup-bar">
                  <KeyerBar
                    language={uiLanguage}
                    settings={keyerSettings}
                    status={keyerStatus}
                    call={keyerCall}
                    setCall={setKeyerCall}
                    station={station}
                    band={band}
                    contest={contest}
                    qsoLog={qsoLog}
                    mhz={radio?.mhz ?? null}
                  />
                </div>
              )}
              {!isPileup && (
                <div className="copy-row">
                <section
                  className={`copy${confidenceStyle === "color" ? " conf-color" : ""}`}
                  style={
                    {
                      "--decoded-color": normalTextColor === "cream" ? "var(--paper)" : textColorValue(normalTextColor),
                    } as CSSProperties
                  }
                >
                  <StreamingTranscriptDisplay
                    segments={visibleSegments}
                    pendingText={streamingPendingText}
                    variant="en"
                    backgroundColor="transparent"
                    backend={backend}
                    fill
                    fontSize={fontSize}
                    highlightCallsigns
                    onCallsignClick={keyerAvailable ? setKeyerCall : undefined}
                    callsignInfo={callsignInfo}
                    showConfidence={station.showConfidence}
                    emptyHint={stream ? t.emptyListening : t.emptyIdle}
                    lineTitles={lineTitles}
                  />
                  {keyerAvailable && (
                    <KeyerBar
                      language={uiLanguage}
                      settings={keyerSettings}
                      status={keyerStatus}
                      call={keyerCall}
                      setCall={setKeyerCall}
                      station={station}
                      band={band}
                      stationWpm={meter.wpm}
                      suggest={suggest}
                      onLogged={onLogged}
                      contest={contest}
                      qsoLog={qsoLog}
                      mhz={radio?.mhz ?? null}
                      prefill={contestPrefill}
                    />
                  )}
                </section>
                </div>
              )}
            </>
          )}
        </main>
        {keyerAvailable && (contest.def || qsoDockOn) && (mode === "normal" || mode === "pileup") && (
          <ContestDock
            language={uiLanguage}
            contest={contest}
            qsoLog={qsoLog}
            onClose={contest.def ? undefined : () => setQsoDockOn(false)}
            cluster={cluster}
            call={keyerCall}
            setCall={setKeyerCall}
            band={band}
            myCall={keyerSettings.myCall}
          />
        )}
        {showPanel && controlPanel}
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={commands}
        title={t.paletteTitle}
        placeholder={t.palettePlaceholder}
        empty={t.paletteEmpty}
      />
      <SessionViewer open={sessionsOpen} onClose={() => setSessionsOpen(false)} language={uiLanguage} />
      <Wizard
        open={wizardOpen}
        onClose={() => {
          setWizardOpen(false);
          setWizardDone(true);
        }}
        language={uiLanguage}
        setLanguage={setUiLanguage}
        theme={appTheme}
        setTheme={setAppTheme}
        myCall={keyerSettings.myCall}
        setMyCall={keyerSettings.setMyCall}
        locator={station.locator}
        setLocator={station.setLocator}
        catState={catState}
        logName={logName}
        hasLogger={keyerAvailable}
        running={Boolean(stream)}
        onStart={() => {
          if (!stream) toggleRun();
        }}
        audioInput={
          <NativeSelect
            label={t.input}
            data={audioInputDevices.map((device, index) => ({
              value: device.deviceId,
              label: device.label || `${t.device} ${index + 1}`,
            }))}
            value={selectedAudioInput}
            onChange={(event) => setSelectedAudioInput(event.currentTarget.value)}
          />
        }
        isMac={IS_MAC}
      />
    </div>
  );
};
