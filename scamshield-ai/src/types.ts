export type Language = string;
export type ThemeMode = "light" | "dark";
export type RiskLevel = "Low" | "Medium" | "High";
export type WorkspaceTab = "chat" | "similarity" | "translate" | "poster" | "code";

export interface User {
  id: string;
  email: string;
  name: string;
  preferred_lang?: Language;
}

export interface Conversation {
  id: string;
  title: string;
  last_risk: RiskLevel | null;
  created_at: string;
  updated_at: string;
}

export interface UrlInspection {
  url: string;
  hostname: string;
  safeBrowsingStatus: "flagged" | "clean" | "unchecked";
  threatTypes: string[];
  structuralWarnings: string[];
  riskVerdict: RiskLevel;
}

export interface MLResult {
  fraudProbability: number;
  predictedClass: "fraud" | "legitimate";
  topSignals: Array<{ token: string; weight: number }>;
  modelName: string;
}

export interface FraudAnalysis {
  risk_level: RiskLevel;
  confidence: number;
  fraud_category: string;
  summary: string;
  explanation: string;
  red_flags: string[];
  recommendations: string[];
  ml: MLResult;
  urls: UrlInspection[];
  safeBrowsingConfigured: boolean;
  ocrText?: string;
  ocrConfidence?: number;
  highThinking?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  inputType: "text" | "image" | "video" | "audio";
  ocrText: string | null;
  analysis: FraudAnalysis | null;
  createdAt: string;
}

export interface SimilarityMatch {
  id: string;
  category: string;
  risk_level: RiskLevel;
  title: string;
  sample_text: string;
  language: Language;
  similarity: number;
}

export interface DeliverableFile {
  path: string;
  content: string;
}
