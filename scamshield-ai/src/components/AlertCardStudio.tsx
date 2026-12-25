import React, { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { getTranslations } from "../i18n.ts";
import type { FraudAnalysis, Language, RiskLevel } from "../types.ts";

interface AlertCardStudioProps {
  language: Language;
  seedAnalysis: FraudAnalysis | null;
}

type ResolutionKey = "1K" | "2K" | "4K";

const RESOLUTIONS: Record<ResolutionKey, { width: number; height: number }> = {
  "1K": { width: 1024, height: 1024 },
  "2K": { width: 2048, height: 2048 },
  "4K": { width: 3840, height: 2160 },
};

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export const AlertCardStudio: React.FC<AlertCardStudioProps> = ({
  language,
  seedAnalysis,
}) => {
  const t = getTranslations(language);
  const [riskLevel, setRiskLevel] = useState<RiskLevel>(
    seedAnalysis?.risk_level ?? "High"
  );
  const [headline, setHeadline] = useState(
    seedAnalysis?.fraud_category ||
      (language === "ta"
        ? "வங்கி KYC & OTP மோசடி எச்சரிக்கை"
        : "Urgent Bank KYC & OTP Phishing Alert")
  );
  const [bodyText, setBodyText] = useState(
    seedAnalysis
      ? `${seedAnalysis.summary}\n\n• ${seedAnalysis.recommendations.slice(0, 3).join("\n• ")}`
      : language === "ta"
      ? "அவசரமாக லிங்கை கிளிக் செய்யச் சொல்லி OTP அல்லது PIN கேட்கும் எந்த செய்தியையும் நம்பாதீர்கள். உங்கள் வங்கியின் அதிகாரப்பூர்வ செயலியை மட்டுமே பயன்படுத்தவும்."
      : "Never click shortened links claiming your bank account or KYC will be suspended tonight. Never share OTP, UPI PIN, or remote-access codes with callers."
  );
  const [resolution, setResolution] = useState<ResolutionKey>("2K");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (seedAnalysis) {
      setRiskLevel(seedAnalysis.risk_level);
      setHeadline(seedAnalysis.fraud_category);
      setBodyText(
        `${seedAnalysis.summary}\n\n• ${seedAnalysis.recommendations.slice(0, 3).join("\n• ")}`
      );
    }
  }, [seedAnalysis]);

  const drawPoster = (
    canvas: HTMLCanvasElement,
    width: number,
    height: number
  ) => {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const scale = width / 1024;
    const accent =
      riskLevel === "High"
        ? "#DC2626"
        : riskLevel === "Medium"
        ? "#D97706"
        : "#16A34A";

    // Dark slate architectural backdrop
    ctx.fillStyle = "#0B1120";
    ctx.fillRect(0, 0, width, height);

    // Subtle geometric grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1 * scale;
    const step = 64 * scale;
    for (let x = 0; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const pad = 72 * scale;
    // Top risk bar
    ctx.fillStyle = accent;
    ctx.fillRect(pad, pad, 160 * scale, 10 * scale);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 ${24 * scale}px "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif`;
    ctx.fillText(
      `SCAMSHIELD AI  ·  ${t.riskLabels[riskLevel].toUpperCase()}`,
      pad,
      pad + 54 * scale
    );

    ctx.fillStyle = "#F8FAFC";
    ctx.font = `700 ${48 * scale}px "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif`;
    const headLines = wrapLines(ctx, headline, width - pad * 2);
    let y = pad + 130 * scale;
    for (const line of headLines.slice(0, 3)) {
      ctx.fillText(line, pad, y);
      y += 62 * scale;
    }

    y += 28 * scale;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();

    y += 56 * scale;
    ctx.fillStyle = "#CBD5E1";
    ctx.font = `400 ${28 * scale}px "DM Sans", "Noto Sans Tamil", sans-serif`;
    for (const para of bodyText.split("\n")) {
      if (!para.trim()) {
        y += 22 * scale;
        continue;
      }
      for (const line of wrapLines(ctx, para, width - pad * 2)) {
        if (y > height - pad - 60 * scale) break;
        ctx.fillText(line, pad, y);
        y += 42 * scale;
      }
    }

    ctx.fillStyle = "#64748B";
    ctx.font = `500 ${20 * scale}px "JetBrains Mono", monospace`;
    ctx.fillText(
      `VERIFIED ADVISORY  ·  ${width}x${height} (${resolution})`,
      pad,
      height - pad
    );
  };

  useEffect(() => {
    if (canvasRef.current) {
      drawPoster(canvasRef.current, 1024, 1024);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riskLevel, headline, bodyText, resolution, language]);

  const handleDownload = () => {
    const { width, height } = RESOLUTIONS[resolution];
    const exportCanvas = document.createElement("canvas");
    drawPoster(exportCanvas, width, height);
    const link = document.createElement("a");
    link.download = `scamshield-alert-${resolution.toLowerCase()}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          {t.posterTitle}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {t.posterDesc}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            {(["High", "Medium", "Low"] as RiskLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setRiskLevel(lvl)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  riskLevel === lvl
                    ? "bg-blue-700 text-white border-blue-700"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                {t.riskLabels[lvl]}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.posterHeadline}
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.posterBody}
            </label>
            <textarea
              rows={5}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.resolutionLabel}:
              </span>
              {(["1K", "2K", "4K"] as ResolutionKey[]).map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setResolution(res)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md border cursor-pointer ${
                    resolution === res
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{t.downloadPoster}</span>
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <canvas
            ref={canvasRef}
            className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800"
          />
        </div>
      </div>
    </div>
  );
};
