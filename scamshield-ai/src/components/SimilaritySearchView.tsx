import React, { useState } from "react";
import { Search, Upload, AlertTriangle, CheckCircle2, ShieldAlert, X } from "lucide-react";
import { runSimilaritySearch } from "../api.ts";
import { getTranslations } from "../i18n.ts";
import type { Language, SimilarityMatch } from "../types.ts";

interface SimilaritySearchViewProps {
  language: Language;
}

export const SimilaritySearchView: React.FC<SimilaritySearchViewProps> = ({
  language,
}) => {
  const t = getTranslations(language);
  const [queryText, setQueryText] = useState("");
  const [media, setMedia] = useState<{
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SimilarityMatch[]>([]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setMedia({
          base64: reader.result,
          mimeType: file.type || "image/png",
          name: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const results = await runSimilaritySearch({
        text: queryText.trim() || undefined,
        mediaBase64: media?.base64,
        mediaMimeType: media?.mimeType,
      });
      setMatches(results);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Similarity search failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          {t.similarityTitle}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {t.similarityDesc}
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <textarea
          rows={3}
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder={t.similarityPlaceholder}
          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>{t.attachMedia}</span>
              <input
                type="file"
                accept="image/*,audio/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {media && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate max-w-[180px]">{media.name}</span>
                <button
                  type="button"
                  onClick={() => setMedia(null)}
                  className="p-0.5 hover:text-red-600 cursor-pointer"
                  aria-label="Remove attachment"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || (!queryText.trim() && !media)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? t.matchingBtn : t.runMatchBtn}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 text-xs rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </form>

      {matches.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {matches.map((m) => (
            <div key={m.id} className="p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {m.risk_level === "High" ? (
                    <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  ) : m.risk_level === "Medium" ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {m.title}
                  </h3>
                </div>
                <span className="text-xs font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                  {t.matchScoreLabel}: {m.similarity}%
                </span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {m.category} · {t.riskLabels[m.risk_level]}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {m.sample_text}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
