"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  appendFinalSegments,
  groupWordsIntoSegments,
  type DeepgramResultsMessage,
  type TranscriptSegment,
} from "@/lib/transcript";

export type AudioSourceMode = "mic" | "mic_and_tab";

export type RecorderStatus =
  | "idle"
  | "connecting"
  | "recording"
  | "reconnecting"
  | "stopping"
  | "error";

export interface StopRecordingResult {
  segments: TranscriptSegment[];
  durationS: number;
}

const PCM_WORKLET_NAME = "meetrix-pcm-processor";

const PCM_WORKLET_SOURCE = `
class MeetrixPcmProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const targetChunkMs = options?.processorOptions?.chunkMs ?? 100;
    this.chunkSamples = Math.max(256, Math.round((sampleRate * targetChunkMs) / 1000));
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;

    this.port.onmessage = (event) => {
      if (event.data === "flush" && this.offset > 0) {
        const tail = this.buffer.slice(0, this.offset);
        this.offset = 0;
        this.port.postMessage(tail.buffer, [tail.buffer]);
      }
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel || channel.length === 0) return true;

    for (let i = 0; i < channel.length; i++) {
      const s = Math.max(-1, Math.min(1, channel[i]));
      this.buffer[this.offset++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.offset >= this.chunkSamples) {
        const out = this.buffer;
        this.buffer = new Int16Array(this.chunkSamples);
        this.offset = 0;
        this.port.postMessage(out.buffer, [out.buffer]);
      }
    }
    return true;
  }
}
registerProcessor("${PCM_WORKLET_NAME}", MeetrixPcmProcessor);
`;

function floatToInt16Buffer(input: Float32Array): ArrayBuffer {
  const pcm = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return pcm.buffer;
}

function mapMediaError(err: unknown, context: "mic" | "tab"): string {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return context === "tab"
        ? "Screen/tab sharing was cancelled or denied. Choose a tab with 'Share tab audio' checked, or switch to Mic only."
        : "Microphone permission was denied. Allow microphone access in your browser settings and try again.";
    }
    if (err.name === "AbortError") {
      return context === "tab"
        ? "Tab sharing was cancelled before starting."
        : "Microphone capture was aborted.";
    }
    if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      return context === "tab"
        ? "No shareable tab or screen source was found."
        : "No microphone was found on this device.";
    }
    if (err.name === "NotReadableError") {
      return context === "tab"
        ? "Unable to capture audio from the selected tab."
        : "Your microphone is currently in use by another application.";
    }
  }
  if (err instanceof Error) return err.message;
  return "Unable to access audio input.";
}

export function useMeetingRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [isLive, setIsLive] = useState(false);
  const [tabAudioActive, setTabAudioActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [elapsedS, setElapsedS] = useState(0);
  const [finalSegments, setFinalSegments] = useState<TranscriptSegment[]>([]);
  const [interimSegments, setInterimSegments] = useState<TranscriptSegment[]>([]);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const statusRef = useRef<RecorderStatus>("idle");
  const isStoppingRef = useRef(false);
  const hasActiveAudioRef = useRef(false);
  const sampleRateRef = useRef<number>(16000);
  const finalSegmentsRef = useRef<TranscriptSegment[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const tabStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const tabSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const mixerNodeRef = useRef<GainNode | null>(null);
  const muteNodeRef = useRef<GainNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);

  const sessionStartPerfRef = useRef<number>(0);
  const socketAudioStartPerfRef = useRef<number>(0);
  const socketOffsetMsRef = useRef<number>(0);
  const lastAudioSentPerfRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const keepAliveTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const finalizeResolverRef = useRef<(() => void) | null>(null);
  const openSocketRef = useRef<(() => Promise<void>) | null>(null);
  const scheduleReconnectRef = useRef<(() => void) | null>(null);

  const updateStatus = useCallback((next: RecorderStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (keepAliveTimerRef.current !== null) {
      window.clearInterval(keepAliveTimerRef.current);
      keepAliveTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }, []);

  const releaseStreams = useCallback(() => {
    hasActiveAudioRef.current = false;

    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      workletNodeRef.current = null;
    }

    if (scriptNodeRef.current) {
      try {
        scriptNodeRef.current.onaudioprocess = null;
        scriptNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      scriptNodeRef.current = null;
    }

    try {
      micSourceRef.current?.disconnect();
    } catch {
      // ignore
    }
    micSourceRef.current = null;

    try {
      tabSourceRef.current?.disconnect();
    } catch {
      // ignore
    }
    tabSourceRef.current = null;

    try {
      mixerNodeRef.current?.disconnect();
    } catch {
      // ignore
    }
    mixerNodeRef.current = null;

    try {
      muteNodeRef.current?.disconnect();
    } catch {
      // ignore
    }
    muteNodeRef.current = null;

    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (tabStreamRef.current) {
      tabStreamRef.current.getTracks().forEach((t) => t.stop());
      tabStreamRef.current = null;
    }

    setTabAudioActive(false);
  }, []);

  const sendPcmChunk = useCallback((buffer: ArrayBuffer) => {
    if (buffer.byteLength === 0 || isStoppingRef.current) return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(buffer);
      lastAudioSentPerfRef.current = performance.now();
      setIsLive(true);
    }
  }, []);

  const fetchTempToken = useCallback(async (): Promise<string> => {
    const res = await fetch("/api/stt-token", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
    });
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
    };
    if (!res.ok || !body.access_token) {
      throw new Error(body.error || "Failed to obtain transcription token.");
    }
    return body.access_token;
  }, []);

  const scheduleReconnect = useCallback(() => {
    if (
      isStoppingRef.current ||
      !hasActiveAudioRef.current ||
      statusRef.current === "idle" ||
      statusRef.current === "error"
    ) {
      return;
    }

    const attempt = reconnectAttemptRef.current + 1;
    if (attempt > 5) {
      updateStatus("error");
      setError(
        "Transcription connection dropped and could not be restored. Your captured transcript is preserved.",
      );
      return;
    }
    reconnectAttemptRef.current = attempt;
    updateStatus("reconnecting");
    const delayMs = Math.min(4000, 500 * 2 ** (attempt - 1));
    reconnectTimerRef.current = window.setTimeout(() => {
      if (isStoppingRef.current || !hasActiveAudioRef.current) return;
      const opener = openSocketRef.current;
      if (!opener) return;
      void opener().catch(() => {
        scheduleReconnectRef.current?.();
      });
    }, delayMs);
  }, [updateStatus]);

  useEffect(() => {
    scheduleReconnectRef.current = scheduleReconnect;
  }, [scheduleReconnect]);

  const openSocket = useCallback(
    async (preFetchedToken?: string): Promise<void> => {
      const token = preFetchedToken ?? (await fetchTempToken());

    const params = new URLSearchParams({
      model: "nova-3",
      diarize_model: "latest",
      encoding: "linear16",
      sample_rate: String(sampleRateRef.current),
      channels: "1",
      interim_results: "true",
      punctuate: "true",
      smart_format: "true",
      endpointing: "300",
      utterance_end_ms: "1000",
      language: "en",
    });
    const wsUrl = `wss://api.deepgram.com/v1/listen?${params.toString()}`;

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl, ["token", token]);
      wsRef.current = ws;
      let settled = false;
      let didOpen = false;

      const connectTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error("Timed out connecting to Deepgram."));
        }
      }, 10_000);

      ws.onopen = () => {
        window.clearTimeout(connectTimeout);
        didOpen = true;
        if (isStoppingRef.current) {
          ws.close();
          if (!settled) {
            settled = true;
            resolve();
          }
          return;
        }

        reconnectAttemptRef.current = 0;

        const nowPerf = performance.now();
        socketOffsetMsRef.current = Math.max(
          0,
          Math.round(nowPerf - sessionStartPerfRef.current),
        );
        socketAudioStartPerfRef.current = nowPerf;
        lastAudioSentPerfRef.current = nowPerf;

        updateStatus("recording");
        setIsLive(true);
        setError(null);

        if (keepAliveTimerRef.current !== null) {
          window.clearInterval(keepAliveTimerRef.current);
        }
        keepAliveTimerRef.current = window.setInterval(() => {
          if (
            ws.readyState === WebSocket.OPEN &&
            performance.now() - lastAudioSentPerfRef.current > 4000
          ) {
            ws.send(JSON.stringify({ type: "KeepAlive" }));
          }
        }, 3000);

        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        let msg:
          | DeepgramResultsMessage
          | { type?: string; description?: string };
        try {
          msg = JSON.parse(event.data) as DeepgramResultsMessage;
        } catch {
          return;
        }

        if (msg.type === "Error") {
          const errMsg = msg as { description?: string };
          setWarning(
            errMsg.description || "Deepgram reported a stream warning.",
          );
          return;
        }

        if (msg.type !== "Results") return;
        const results = msg as DeepgramResultsMessage;
        const alt = results.channel?.alternatives?.[0];
        if (!alt) return;

        const words = alt.words ?? [];
        const transcript = alt.transcript ?? "";

        if (words.length > 0 || transcript.trim().length > 0) {
          const lastWord = words[words.length - 1];
          const audioEndSec = lastWord
            ? lastWord.end
            : (results.start ?? 0) + (results.duration ?? 0);
          const elapsedSocketMs =
            performance.now() - socketAudioStartPerfRef.current;
          const measuredLag = Math.max(
            0,
            Math.round(elapsedSocketMs - audioEndSec * 1000),
          );
          setLatencyMs(measuredLag);
        }

        const grouped = groupWordsIntoSegments(
          words,
          socketOffsetMsRef.current,
          transcript,
          results.start ?? 0,
          results.duration ?? 0,
        );

        if (results.is_final || results.from_finalize) {
          if (grouped.length > 0) {
            const merged = appendFinalSegments(
              finalSegmentsRef.current,
              grouped,
            );
            finalSegmentsRef.current = merged;
            setFinalSegments(merged);
          }
          setInterimSegments([]);
          if (results.from_finalize && finalizeResolverRef.current) {
            finalizeResolverRef.current();
            finalizeResolverRef.current = null;
          }
        } else if (grouped.length > 0) {
          setInterimSegments(grouped);
        }
      };

      ws.onerror = () => {
        if (!settled) {
          window.clearTimeout(connectTimeout);
          settled = true;
          reject(new Error("Deepgram WebSocket connection error."));
        }
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        setIsLive(false);
        if (keepAliveTimerRef.current !== null) {
          window.clearInterval(keepAliveTimerRef.current);
          keepAliveTimerRef.current = null;
        }

        if (finalizeResolverRef.current) {
          finalizeResolverRef.current();
          finalizeResolverRef.current = null;
        }

        if (!settled) {
          settled = true;
          reject(new Error("Deepgram WebSocket closed before opening."));
          return;
        }

        if (didOpen) {
          scheduleReconnect();
        }
      };
    });
  }, [fetchTempToken, scheduleReconnect, updateStatus]);

  useEffect(() => {
    openSocketRef.current = () => openSocket();
  }, [openSocket]);

  const setupAudioPipeline = useCallback(
    async (micStream: MediaStream, tabStream: MediaStream | null) => {
      let audioCtx: AudioContext;
      try {
        audioCtx = new AudioContext({ sampleRate: 16000 });
      } catch {
        audioCtx = new AudioContext();
      }
      if (audioCtx.state === "suspended") {
        await Promise.race([
          audioCtx.resume(),
          new Promise<void>((r) => window.setTimeout(r, 2000)),
        ]);
      }
      audioContextRef.current = audioCtx;
      sampleRateRef.current = audioCtx.sampleRate;

      const mixer = audioCtx.createGain();
      mixer.gain.value = 1;
      mixerNodeRef.current = mixer;

      const mute = audioCtx.createGain();
      mute.gain.value = 0;
      mute.connect(audioCtx.destination);
      muteNodeRef.current = mute;

      const micSource = audioCtx.createMediaStreamSource(micStream);
      micSource.connect(mixer);
      micSourceRef.current = micSource;

      if (tabStream) {
        const tabAudioTracks = tabStream.getAudioTracks();
        if (tabAudioTracks.length > 0) {
          const tabAudioOnlyStream = new MediaStream(tabAudioTracks);
          const tabSource =
            audioCtx.createMediaStreamSource(tabAudioOnlyStream);
          tabSource.connect(mixer);
          tabSourceRef.current = tabSource;
          setTabAudioActive(true);
        }
      }

      if (audioCtx.audioWorklet) {
        const workletUrl = URL.createObjectURL(
          new Blob([PCM_WORKLET_SOURCE], { type: "application/javascript" }),
        );
        try {
          await Promise.race([
            audioCtx.audioWorklet.addModule(workletUrl),
            new Promise<never>((_, reject) =>
              window.setTimeout(
                () => reject(new Error("AudioWorklet load timeout")),
                3000,
              ),
            ),
          ]);
          const workletNode = new AudioWorkletNode(audioCtx, PCM_WORKLET_NAME, {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            channelCount: 1,
            channelCountMode: "explicit",
            processorOptions: { chunkMs: 100 },
          });
          workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
            if (event.data instanceof ArrayBuffer) {
              sendPcmChunk(event.data);
            }
          };
          mixer.connect(workletNode);
          workletNode.connect(mute);
          workletNodeRef.current = workletNode;
          hasActiveAudioRef.current = true;
          return;
        } catch {
          // Fall back to ScriptProcessorNode below if worklet setup fails
        } finally {
          URL.revokeObjectURL(workletUrl);
        }
      }

      const scriptNode = audioCtx.createScriptProcessor(2048, 1, 1);
      scriptNode.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        sendPcmChunk(floatToInt16Buffer(input));
      };
      mixer.connect(scriptNode);
      scriptNode.connect(mute);
      scriptNodeRef.current = scriptNode;
      hasActiveAudioRef.current = true;
    },
    [sendPcmChunk],
  );

  const start = useCallback(
    async (mode: AudioSourceMode = "mic") => {
      if (statusRef.current !== "idle" && statusRef.current !== "error") {
        return;
      }

      isStoppingRef.current = false;
      setError(null);
      setWarning(null);
      setTabAudioActive(false);
      setFinalSegments([]);
      finalSegmentsRef.current = [];
      setInterimSegments([]);
      setElapsedS(0);
      setLatencyMs(null);
      reconnectAttemptRef.current = 0;
      updateStatus("connecting");

      let currentContext: "mic" | "tab" = "mic";

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "Audio capture is not supported in this browser. Use desktop Chrome or Edge.",
          );
        }

        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micStreamRef.current = micStream;

        let activeTabStream: MediaStream | null = null;

        if (mode === "mic_and_tab") {
          currentContext = "tab";
          if (!navigator.mediaDevices?.getDisplayMedia) {
            throw new Error(
              "Tab audio sharing is not supported in this browser. Use desktop Chrome or Edge.",
            );
          }

          const tabStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          tabStreamRef.current = tabStream;

          const tabAudioTracks = tabStream.getAudioTracks();
          const tabVideoTracks = tabStream.getVideoTracks();

          if (tabAudioTracks.length === 0) {
            tabStream.getTracks().forEach((t) => t.stop());
            tabStreamRef.current = null;
            setWarning(
              "Tab audio was not shared ('Share tab audio' was left unchecked). Recording microphone only.",
            );
          } else {
            activeTabStream = tabStream;

            const handleTabShareEnded = () => {
              if (isStoppingRef.current) return;
              try {
                tabSourceRef.current?.disconnect();
              } catch {
                // ignore
              }
              tabSourceRef.current = null;
              if (tabStreamRef.current) {
                tabStreamRef.current.getTracks().forEach((t) => t.stop());
                tabStreamRef.current = null;
              }
              setTabAudioActive(false);
              setWarning(
                "Tab sharing ended. Continuing recording with microphone audio only.",
              );
            };

            tabAudioTracks.forEach((track) => {
              track.addEventListener("ended", handleTabShareEnded, {
                once: true,
              });
            });
            tabVideoTracks.forEach((track) => {
              track.addEventListener("ended", handleTabShareEnded, {
                once: true,
              });
            });
          }
        }

        const [, token] = await Promise.all([
          setupAudioPipeline(micStream, activeTabStream),
          fetchTempToken(),
        ]);

        sessionStartPerfRef.current = performance.now();
        elapsedTimerRef.current = window.setInterval(() => {
          setElapsedS(
            Math.max(
              0,
              Math.floor(
                (performance.now() - sessionStartPerfRef.current) / 1000,
              ),
            ),
          );
        }, 500);

        await openSocket(token);
      } catch (err) {
        clearTimers();
        releaseStreams();
        setIsLive(false);
        updateStatus("error");
        setError(mapMediaError(err, currentContext));
      }
    },
    [
      clearTimers,
      fetchTempToken,
      openSocket,
      releaseStreams,
      setupAudioPipeline,
      updateStatus,
    ],
  );

  const stop = useCallback(async (): Promise<StopRecordingResult> => {
    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.port.postMessage("flush");
      } catch {
        // ignore
      }
      await new Promise((r) => window.setTimeout(r, 40));
    }

    isStoppingRef.current = true;
    setIsLive(false);
    updateStatus("stopping");

    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => {
          finalizeResolverRef.current = null;
          resolve();
        }, 2000);
        finalizeResolverRef.current = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        try {
          ws.send(JSON.stringify({ type: "Finalize" }));
        } catch {
          window.clearTimeout(timeout);
          finalizeResolverRef.current = null;
          resolve();
        }
      });

      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: "CloseStream" }));
        } catch {
          // ignore
        }
        ws.close();
      }
    }
    wsRef.current = null;

    const durationS = sessionStartPerfRef.current
      ? Math.max(
          1,
          Math.round((performance.now() - sessionStartPerfRef.current) / 1000),
        )
      : elapsedS;

    clearTimers();
    releaseStreams();
    setInterimSegments([]);
    updateStatus("idle");

    return {
      segments: finalSegmentsRef.current,
      durationS,
    };
  }, [clearTimers, elapsedS, releaseStreams, updateStatus]);

  const reset = useCallback(() => {
    isStoppingRef.current = true;
    clearTimers();
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
    releaseStreams();
    finalSegmentsRef.current = [];
    setFinalSegments([]);
    setInterimSegments([]);
    setElapsedS(0);
    setLatencyMs(null);
    setError(null);
    setWarning(null);
    setIsLive(false);
    updateStatus("idle");
  }, [clearTimers, releaseStreams, updateStatus]);

  useEffect(() => {
    return () => {
      isStoppingRef.current = true;
      clearTimers();
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
      releaseStreams();
    };
  }, [clearTimers, releaseStreams]);

  return {
    status,
    isLive,
    tabAudioActive,
    error,
    warning,
    elapsedS,
    finalSegments,
    interimSegments,
    latencyMs,
    start,
    stop,
    reset,
  };
}
