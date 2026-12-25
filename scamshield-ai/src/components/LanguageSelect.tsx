import React from "react";
import { ChevronDown, Languages } from "lucide-react";
import {
  SUPPORTED_LANGUAGES,
  formatLanguageLabel,
} from "../../shared/languages.ts";

interface LanguageSelectProps {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  includeAuto?: boolean;
  autoLabel?: string;
  compact?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const LanguageSelect: React.FC<LanguageSelectProps> = ({
  value,
  onChange,
  disabled = false,
  includeAuto = false,
  autoLabel = "Auto-detect",
  compact = false,
  ariaLabel = "Select language",
  className = "",
}) => {
  return (
    <div className={`relative inline-flex items-center ${className}`}>
      {compact && (
        <Languages
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 w-3.5 h-3.5 text-slate-600 dark:text-slate-300"
        />
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-label={ariaLabel}
        className={`appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${
          compact
            ? "pl-8 pr-7 py-1.5 text-xs max-w-[165px]"
            : "w-full pl-3.5 pr-9 py-2.5 text-sm"
        }`}
      >
        {includeAuto && (
          <option value="auto" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
            {autoLabel}
          </option>
        )}
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option
            key={lang.code}
            value={lang.code}
            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            {compact ? lang.nativeName : formatLanguageLabel(lang)}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={`pointer-events-none absolute text-slate-500 dark:text-slate-400 ${
          compact ? "right-2 w-3.5 h-3.5" : "right-2.5 w-4 h-4"
        }`}
      />
    </div>
  );
};
