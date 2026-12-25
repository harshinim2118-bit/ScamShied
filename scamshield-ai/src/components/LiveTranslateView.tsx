import React, { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Mic, MicOff, Radio } from "lucide-react";
import { getInMemoryToken } from "../api.ts";
import { getTranslations } from "../i18n.ts";
import {
  formatLanguageLabel,
  getLanguageOption,
} from "../../shared/languages.ts";
import { LanguageSelect } from "./LanguageSelect.tsx";
import type { Language } from "../types.ts";

interface LiveTranslateViewProps {
  language: Language;
}

function pcmToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function playPcm24kChunk(
  ctx: AudioContext,
  base64Data: string,
  nextStartTimeRef: React.MutableRefObject<number>
) {
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }

  const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
  audioBuffer.getChannelData(0).set(float32);

  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(ctx.destination);

  const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
  source.start(startAt);
  nextStartTimeRef.current = startAt + audioBuffer.duration;
}

export const LiveTranslateView: React.FC<LiveTranslateViewProps> = ({
  language,
}) => {
  const t = getTranslations(language);
  const [sourceLang, setSourceLang] = useState<string>("auto");
  const [targetLang, setTargetLang] = useState<string>(
    language === "en" ? "ta" : language
  );
  const [active, setActive] = useState(false);
  const [statusText, setStatusText] = useState<string>(t.micIdle);
  const [error, setError] = useState<string | null>(null);
  const [inputTranscript, setInputTranscript] = useState("");
  const [outputTranscript, setOutputTranscript] = useState("");

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const stopSession = () => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;

    if (inputCtxRef.current && inputCtxRef.current.state !== "closed") {
      void inputCtxRef.current.close();
    }
    inputCtxRef.current = null;

    if (outputCtxRef.current && outputCtxRef.current.state !== "closed") {
      void outputCtxRef.current.close();
    }
    outputCtxRef.current = null;

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.close();
    }
    wsRef.current = null;
    nextStartTimeRef.current = 0;
    setActive(false);
    setStatusText(t.micIdle);
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active) {
      setStatusText(t.micIdle);
    }
  }, [active, t.micIdle]);

  const handleSwapLanguages = () => {
    if (active) return;
    if (sourceLang === "auto") {
      const fallbackNext = targetLang === "en" ? "ta" : "en";
      setSourceLang(targetLang);
      setTargetLang(fallbackNext);
    } else {
      const prevSource = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSource);
    }
  };

  const startSession = async () => {
    setError(null);
    setInputTranscript("");
    setOutputTranscript("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const token = getInMemoryToken();
      const qs = new URLSearchParams({
        source: sourceLang,
        target: targetLang,
      });
      if (token) qs.set("token", token);

      const ws = new WebSocket(
        `${protocol}//${window.location.host}/ws/live-translate?${qs.toString()}`
      );
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            const base64 = pcmToBase64(e.inputBuffer.getChannelData(0));
            wsRef.current.send(JSON.stringify({ audio: base64 }));
          }
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
        setActive(true);
        setStatusText(t.micReady);
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data as string) as {
          inputTranscript?: string;
          outputTranscript?: string;
          audio?: string;
          error?: string;
        };
        if (msg.error) {
          setError(msg.error);
          stopSession();
          return;
        }
        if (msg.inputTranscript) {
          setInputTranscript((prev) => `${prev} ${msg.inputTranscript}`.trim());
        }
        if (msg.outputTranscript) {
          setOutputTranscript((prev) => `${prev} ${msg.outputTranscript}`.trim());
        }
        if (msg.audio && outputCtxRef.current) {
          playPcm24kChunk(outputCtxRef.current, msg.audio, nextStartTimeRef);
        }
      };

      ws.onerror = () => {
        setError("Live translation WebSocket connection failed.");
        stopSession();
      };

      ws.onclose = () => {
        stopSession();
      };
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Microphone access is required for live voice translation."
      );
      stopSession();
    }
  };

  const sourceDisplay =
    sourceLang === "auto"
      ? t.autoDetectLabel
      : formatLanguageLabel(getLanguageOption(sourceLang));
  const targetDisplay = formatLanguageLabel(getLanguageOption(targetLang));

  return (
    <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          {t.translateTitle}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {t.translateDesc}
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        {/* Both-side language selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <div className="space-y-1.5 min-w-0">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              {t.sourceLangLabel}
            </label>
            <LanguageSelect
              value={sourceLang}
              onChange={setSourceLang}
              disabled={active}
              includeAuto
              autoLabel={t.autoDetectLabel}
              ariaLabel={t.sourceLangLabel}
              className="w-full"
            />
          </div>

          <button
            type="button"
            disabled={active}
            onClick={handleSwapLanguages}
            title={t.swapLangsLabel}
            aria-label={t.swapLangsLabel}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0 justify-self-center"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="space-y-1.5 min-w-0">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              {t.targetLangLabel}
            </label>
            <LanguageSelect
              value={targetLang}
              onChange={setTargetLang}
              disabled={active}
              ariaLabel={t.targetLangLabel}
              className="w-full"
            />
          </div>
        </div>

        {/* Status & Start/Stop */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <Radio
              className={`w-4 h-4 ${
                active ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"
              }`}
            />
            <span>{statusText}</span>
          </div>

          <button
            type="button"
            onClick={active ? stopSession : startSession}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              active
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-blue-700 hover:bg-blue-800 text-white"
            }`}
          >
            {active ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{active ? t.stopMicBtn : t.startMicBtn}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 text-xs rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 min-h-[160px]">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              <span className="truncate">{t.youSaid}</span>
              <span className="font-normal text-slate-400 dark:text-slate-500 truncate">
                {sourceDisplay}
              </span>
            </div>
            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              {inputTranscript || "—"}
            </p>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 min-h-[160px]">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              <span className="truncate">{t.translatedSpeech}</span>
              <span className="font-normal text-slate-400 dark:text-slate-500 truncate">
                {targetDisplay}
              </span>
            </div>
            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              {outputTranscript || "—"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
