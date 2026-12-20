import { useEffect, useRef, useState } from "react";

// HamNoise (https://github.com/e04/HamNoise) CW denoiser, run as an
// AudioWorklet in front of the passthrough and (optionally) the decoder.
const HAMNOISE_MODEL_CW_V2 = 3;
const HAMNOISE_OUTPUT_BUFFER_MS = 30;

type UseDenoisedStreamParams = {
  stream: MediaStream | null;
  active: boolean;
  wet: number;
};

let wasmBytesPromise: Promise<ArrayBuffer> | null = null;

function loadWasmBytes(): Promise<ArrayBuffer> {
  if (!wasmBytesPromise) {
    wasmBytesPromise = fetch(`${import.meta.env.BASE_URL}denoise-cw.wasm`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HamNoise WASM load failed: ${response.status}`);
        }
        return response.arrayBuffer();
      })
      .catch((error) => {
        wasmBytesPromise = null;
        throw error;
      });
  }
  return wasmBytesPromise;
}

export function useDenoisedStream({
  stream,
  active,
  wet,
}: UseDenoisedStreamParams): MediaStream | null {
  const [denoisedStream, setDenoisedStream] = useState<MediaStream | null>(
    null,
  );
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const wetRef = useRef(wet);
  wetRef.current = wet;

  const postParams = () => {
    workletRef.current?.port.postMessage({
      type: "params",
      enabled: true,
      wet: wetRef.current,
      gain: 1,
      modelId: HAMNOISE_MODEL_CW_V2,
      outputLatencyMs: HAMNOISE_OUTPUT_BUFFER_MS,
    });
  };

  useEffect(() => {
    if (!stream || !active) {
      return;
    }

    let cancelled = false;
    const audioContext = new AudioContext({ latencyHint: "interactive" });

    const start = async () => {
      const wasmBytes = await loadWasmBytes();
      await audioContext.audioWorklet.addModule(
        `${import.meta.env.BASE_URL}denoise-worklet.js`,
      );
      if (cancelled) {
        return;
      }

      const source = audioContext.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(audioContext, "denoise-worklet", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        processorOptions: {
          wasmBytes,
          modelId: HAMNOISE_MODEL_CW_V2,
          outputLatencyMs: HAMNOISE_OUTPUT_BUFFER_MS,
        },
      });
      const destination = audioContext.createMediaStreamDestination();
      destination.channelCount = 1;

      worklet.port.onmessage = (event) => {
        if (event.data?.type === "ready") {
          postParams();
        } else if (event.data?.type === "error") {
          console.error("HamNoise worklet error:", event.data.message);
        }
      };

      source.connect(worklet);
      worklet.connect(destination);
      workletRef.current = worklet;
      postParams();
      await audioContext.resume();
      if (!cancelled) {
        setDenoisedStream(destination.stream);
      }
    };

    start().catch((error) => {
      if (!cancelled) {
        console.error("Failed to start HamNoise noise reduction.", error);
      }
    });

    return () => {
      cancelled = true;
      workletRef.current = null;
      setDenoisedStream(null);
      void audioContext.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream, active]);

  useEffect(() => {
    postParams();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wet]);

  return denoisedStream;
}
