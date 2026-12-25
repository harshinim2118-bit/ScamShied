export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  bcp47: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", name: "English", nativeName: "English", bcp47: "en-US" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", bcp47: "ta-IN" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", bcp47: "hi-IN" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", bcp47: "te-IN" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", bcp47: "ml-IN" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", bcp47: "kn-IN" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা", bcp47: "bn-IN" },
  { code: "mr", name: "Marathi", nativeName: "मराठी", bcp47: "mr-IN" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", bcp47: "gu-IN" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ", bcp47: "pa-IN" },
  { code: "ur", name: "Urdu", nativeName: "اردو", bcp47: "ur-PK" },
  { code: "es", name: "Spanish", nativeName: "Español", bcp47: "es-ES" },
  { code: "fr", name: "French", nativeName: "Français", bcp47: "fr-FR" },
  { code: "de", name: "German", nativeName: "Deutsch", bcp47: "de-DE" },
  { code: "pt", name: "Portuguese", nativeName: "Português", bcp47: "pt-BR" },
  { code: "it", name: "Italian", nativeName: "Italiano", bcp47: "it-IT" },
  { code: "ru", name: "Russian", nativeName: "Русский", bcp47: "ru-RU" },
  { code: "ar", name: "Arabic", nativeName: "العربية", bcp47: "ar-SA" },
  { code: "zh", name: "Chinese", nativeName: "中文", bcp47: "zh-CN" },
  { code: "ja", name: "Japanese", nativeName: "日本語", bcp47: "ja-JP" },
  { code: "ko", name: "Korean", nativeName: "한국어", bcp47: "ko-KR" },
  { code: "id", name: "Indonesian", nativeName: "Bahasa Indonesia", bcp47: "id-ID" },
  { code: "th", name: "Thai", nativeName: "ไทย", bcp47: "th-TH" },
  { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt", bcp47: "vi-VN" },
  { code: "tr", name: "Turkish", nativeName: "Türkçe", bcp47: "tr-TR" },
];

const LANGUAGE_LOOKUP = new Map<string, LanguageOption>(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang])
);

export function normalizeLanguageCode(input: unknown, fallback = "en"): string {
  if (typeof input !== "string") return fallback;
  const normalized = input.trim().toLowerCase().split("-")[0];
  return LANGUAGE_LOOKUP.has(normalized) ? normalized : fallback;
}

export function getLanguageOption(code: string): LanguageOption {
  const normalized = normalizeLanguageCode(code, "en");
  return LANGUAGE_LOOKUP.get(normalized) ?? SUPPORTED_LANGUAGES[0];
}

export function formatLanguageLabel(option: LanguageOption): string {
  return option.name === option.nativeName
    ? option.name
    : `${option.name} (${option.nativeName})`;
}
