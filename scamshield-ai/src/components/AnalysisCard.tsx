import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  Image as ImageIcon,
  Pause,
  Play,
  ShieldAlert,
  Square,
  Volume2,
} from "lucide-react";
import { synthesizeTts } from "../api.ts";
import { getTranslations } from "../i18n.ts";
import type { FraudAnalysis, Language, RiskLevel } from "../types.ts";

interface AnalysisCardProps {
  analysis: FraudAnalysis;
  language: Language;
  onExportAlertCard: (analysis: FraudAnalysis) => void;
}

function RiskIndicator({
  level,
  label,
}: {
  level: RiskLevel;
  label: string;
}) {
  if (level === "High") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/70 whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (level === "Medium") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/70 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/70 whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export const AnalysisCard: React.FC<AnalysisCardProps> = ({
  analysis,
  language,
  onExportAlertCard,
}) => {
  const t = getTranslations(language);
  const [showOcr, setShowOcr] = useState(false);
  const [audioState, setAudioState] = useState<
    "idle" | "loading" | "playing" | "paused"
  >("idle");
  const [ttsError, setTtsError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cachedLangRef = useRef<Language | null>(null);
  const cachedSrcRef = useRef<string | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setAudioState("idle");
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cachedLangRef.current && cachedLangRef.current !== language) {
      stopAudio();
      cachedSrcRef.current = null;
      cachedLangRef.current = null;
    }
  }, [language]);

  const handleListen = async () => {
    setTtsError(null);

    if (audioRef.current && cachedSrcRef.current && cachedLangRef.current === language) {
      try {
        audioRef.current.currentTime = 0;
        await audioRef.current.play();
        setAudioState("playing");
        return;
      } catch {
        // Fall through to re-create Audio element
      }
    }

    setAudioState("loading");
    try {
      const script = [
        `${t.riskLabels[analysis.risk_level]}. ${analysis.fraud_category}.`,
        analysis.explanation,
        analysis.recommendations.length > 0
          ? `${t.recommendationsLabel}: ${analysis.recommendations.slice(0, 3).join(". ")}`
          : "",
      ]
        .filter(Boolean)
        .join(" ");

      const { audioBase64 } = await synthesizeTts(script, language);
      const dataUrl = `data:audio/wav;base64,${audioBase64}`;
      cachedSrcRef.current = dataUrl;
      cachedLangRef.current = language;

      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(dataUrl);
      audio.onended = () => setAudioState("idle");
      audio.onerror = () => {
        setTtsError("Audio playback failed.");
        setAudioState("idle");
      };
      audioRef.current = audio;
      await audio.play();
      setAudioState("playing");
    } catch (err: unknown) {
      setTtsError(err instanceof Error ? err.message : "Audio playback failed.");
      setAudioState("idle");
    }
  };

  const handlePause = () => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setAudioState("paused");
    }
  };

  const handleResume = async () => {
    if (audioRef.current) {
      try {
        await audioRef.current.play();
        setAudioState("playing");
      } catch (err: unknown) {
        setTtsError(err instanceof Error ? err.message : "Could not resume audio.");
      }
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
      {/* Header row */}
      <div className="p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <RiskIndicator
              level={analysis.risk_level}
              label={t.riskLabels[analysis.risk_level]}
            />
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {t.confidenceLabel}: {analysis.confidence}%
              <span aria-hidden="true"> · </span>
              {t.mlScoreLabel}: {analysis.ml?.fraudProbability ?? 0}%
            </span>
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {analysis.fraud_category}
          </h3>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {analysis.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {audioState === "idle" || audioState === "loading" ? (
            <button
              type="button"
              onClick={handleListen}
              disabled={audioState === "loading"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>
                {audioState === "loading" ? t.listeningBtn : t.listenBtn}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              {audioState === "playing" ? (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>{t.pauseAudio}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResume}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{t.resumeAudio}</span>
                </button>
              )}
              <button
                type="button"
                onClick={stopAudio}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{t.stopAudio}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onExportAlertCard(analysis)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{t.createAlertCard}</span>
          </button>
        </div>
      </div>

      {ttsError && (
        <div className="px-5 py-2 text-xs text-red-600 dark:text-red-400">
          {ttsError}
        </div>
      )}

      {/* Explanation & Red Flags */}
      <div className="p-5 space-y-4">
        <div>
          <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
            {t.explanationLabel}
          </h4>
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
            {analysis.explanation}
          </p>
        </div>

        {analysis.red_flags && analysis.red_flags.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              {t.redFlagsLabel}
            </h4>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
              {analysis.red_flags.map((flag, i) => (
                <li key={i}>{flag}</li>
              ))}
            </ul>
          </div>
        )}

        {analysis.recommendations && analysis.recommendations.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              {t.recommendationsLabel}
            </h4>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
              {analysis.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* ML Signals & URL Inspection */}
      {(analysis.ml?.topSignals?.length > 0 || (analysis.urls && analysis.urls.length > 0)) && (
        <div className="p-5 space-y-4 bg-slate-50/70 dark:bg-slate-950/40">
          {analysis.ml?.topSignals?.length > 0 && (
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {analysis.ml.modelName}
              </span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono">
                {analysis.ml.topSignals.map((s) => s.token).join(", ")}
              </span>
            </div>
          )}

          {analysis.urls && analysis.urls.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  <span>{t.urlCheckLabel}</span>
                </span>
                <span>
                  {analysis.safeBrowsingConfigured
                    ? t.safeBrowsingActive
                    : t.safeBrowsingStructural}
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                {analysis.urls.map((u, idx) => (
                  <div key={idx} className="p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                        {u.url}
                      </span>
                      <RiskIndicator
                        level={u.riskVerdict}
                        label={t.riskLabels[u.riskVerdict]}
                      />
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {u.threatTypes.length > 0
                        ? `${t.flaggedThreat}: ${u.threatTypes.join(", ")}`
                        : u.structuralWarnings.length > 0
                        ? u.structuralWarnings.join(" · ")
                        : t.noThreats}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* OCR Disclosure */}
      {analysis.ocrText && (
        <div className="px-5 py-3">
          <button
            type="button"
            onClick={() => setShowOcr((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <span>
              {t.ocrLabel}
              {typeof analysis.ocrConfidence === "number"
                ? ` · ${analysis.ocrConfidence}%`
                : ""}
            </span>
            {showOcr ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
          {showOcr && (
            <pre className="mt-2.5 p-3 text-xs font-mono whitespace-pre-wrap rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
              {analysis.ocrText}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
