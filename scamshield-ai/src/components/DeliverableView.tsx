import React, { useEffect, useState } from "react";
import { Check, Copy, Download, FileCode2 } from "lucide-react";
import { downloadDeliverableZip, fetchDeliverableFiles } from "../api.ts";
import { getTranslations } from "../i18n.ts";
import type { DeliverableFile, Language } from "../types.ts";

interface DeliverableViewProps {
  language: Language;
}

export const DeliverableView: React.FC<DeliverableViewProps> = ({
  language,
}) => {
  const t = getTranslations(language);
  const [files, setFiles] = useState<DeliverableFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>("README.md");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDeliverableFiles()
      .then((list) => {
        setFiles(list);
        if (list.length > 0 && !list.some((f) => f.path === "README.md")) {
          setSelectedPath(list[0].path);
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load deliverable files.");
      })
      .finally(() => setLoading(false));
  }, []);

  const activeFile = files.find((f) => f.path === selectedPath);

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadZip = async () => {
    try {
      await downloadDeliverableZip();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ZIP download failed.");
    }
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {t.codeTitle}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {t.codeDesc}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{t.downloadZip}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 text-xs rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-sm text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
          Loading source files...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-3 space-y-1 max-h-[560px] overflow-y-auto bg-slate-50/70 dark:bg-slate-950/40">
            {files.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => setSelectedPath(f.path)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-mono rounded-lg transition-colors cursor-pointer ${
                  f.path === selectedPath
                    ? "bg-blue-700 text-white"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{f.path}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                python_flask_deliverable/{selectedPath}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t.copied : t.copyFile}</span>
              </button>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed overflow-auto max-h-[510px] text-slate-800 dark:text-slate-200 bg-slate-50/40 dark:bg-slate-950/60">
              {activeFile?.content || ""}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
