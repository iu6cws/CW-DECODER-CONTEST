export type Lang = "en" | "ja";
// "alt": l'altro modello inglese (originale o contest), per ridecodificare (IU6CWS 1.7.0).
export type EnglishModelVariant = "standard" | "narrow" | "alt";
// Pesi del modello inglese: originale DeepCW o riallenato sui contest (IU6CWS).
export type EnglishModelChoice = "original" | "contest";
export type ModelKey =
  | "en"
  | "en_alt"
  | "en_narrow"
  | "ja";
export type InferenceDecodeMode = "display" | "plain" | "detailed";
export type InferenceWordSpaceSpan = {
  startFrame: number;
  endFrame: number;
};
export type InferenceCharacterSpan = {
  char: string;
  startFrame: number;
  endFrame: number;
  confidence?: number;
};

export type InferenceBackend = "wasm" | "webgpu";
export type LoadProgressStage = "ort" | "model";

export const INFERENCE_BACKEND_OPTIONS = [
  { value: "wasm", label: "WASM" },
  { value: "webgpu", label: "WebGPU" },
] as const;
export const MODEL_KEYS: readonly ModelKey[] = [
  "en",
  "en_alt",
  "en_narrow",
  "ja",
] as const;

export function getModelKey(
  lang: Lang,
  englishModelVariant: EnglishModelVariant = "standard",
): ModelKey {
  if (lang === "ja") {
    return "ja";
  }

  if (englishModelVariant === "narrow") {
    return "en_narrow";
  }

  if (englishModelVariant === "alt") {
    return "en_alt";
  }

  return "en";
}

export type WorkerRequest =
  | {
      id: number;
      type: "loadModel";
      lang: Lang;
      backend: InferenceBackend;
      englishModelVariant?: EnglishModelVariant;
    }
  | {
      id: number;
      type: "runInference";
      lang: Lang;
      backend: InferenceBackend;
      audioBuffer: Float32Array;
      filterFreq: number | null;
      filterWidth: number;
      shiftTargetFreq?: number;
      englishModelVariant?: EnglishModelVariant;
      decodeMode?: InferenceDecodeMode;
    }
  | {
      id: number;
      type: "runPileupInference";
      backend: InferenceBackend;
      audioBuffer: Float32Array;
      tracks: { id: number; frequency: number }[];
      /** 2.0.0: "narrow" (veloce, di serie) o "standard" (modello scelto, con la banda filterWidth). */
      variant?: "narrow" | "standard";
      filterWidth?: number;
    }
  | {
      id: number;
      type: "setEnglishModel";
      backend: InferenceBackend;
      choice: EnglishModelChoice;
    }
  | {
      id: number;
      type: "resetCwDetectionState";
      backend: InferenceBackend;
    }
  | {
      id: number;
      type: "detectCwBins";
      backend: InferenceBackend;
      audioBuffer: Float32Array;
      minFreqHz: number;
      maxFreqHz: number;
      lockSnrThresholdDb: number;
      releaseSnrThresholdDb: number;
      lockedFrequencies: number[];
    };

export type WorkerResponse =
  | {
      id: number;
      type: "loadProgress";
      stage: LoadProgressStage;
      backend: InferenceBackend;
      progress: number;
      modelKey?: ModelKey;
    }
  | { id: number; type: "modelLoaded" }
  | { id: number; type: "stateReset" }
  | {
      id: number;
      type: "inferenceResult";
      text: string;
      plainText?: string;
      wordSpaceSpans?: InferenceWordSpaceSpan[];
      characterSpans?: InferenceCharacterSpan[];
    }
  | {
      id: number;
      type: "pileupInferenceResult";
      textMap: Record<number, string>;
    }
  | {
      id: number;
      type: "cwDetectionResult";
      candidates: { frequency: number; snrDb: number }[];
    }
  | { id: number; type: "error"; error: string };
