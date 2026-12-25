import { GoogleGenAI } from "@google/genai";
import { getLanguageOption } from "../shared/languages.ts";
import type { MLClassificationResult } from "./mlClassifier.ts";
import type { UrlInspectionResult } from "./urlScanner.ts";

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

export interface FraudAnalysisOutput {
  risk_level: "Low" | "Medium" | "High";
  confidence: number;
  fraud_category: string;
  summary: string;
  explanation: string;
  red_flags: string[];
  recommendations: string[];
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b(503|502|504|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|timeout)\b/i.test(
    msg
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function analyzeFraudWithGemini(params: {
  userText: string;
  ocrText?: string;
  mlResult: MLClassificationResult;
  urlResults: UrlInspectionResult[];
  safeBrowsingConfigured: boolean;
  language: string;
  highThinking?: boolean;
  mediaAttachment?: {
    type: "image" | "video" | "audio";
    mimeType: string;
    base64Data: string;
  };
}): Promise<FraudAnalysisOutput> {
  const {
    userText,
    ocrText,
    mlResult,
    urlResults,
    safeBrowsingConfigured,
    language,
    highThinking,
    mediaAttachment,
  } = params;

  const langOption = getLanguageOption(language);
  const targetLanguageDesc = `${langOption.name} (${langOption.nativeName}) — write fraud_category, summary, explanation, red_flags, and recommendations in natural, clear ${langOption.name}. Keep risk_level strictly as one of 'Low', 'Medium', or 'High'.`;

  const systemInstruction = `You are ScamShield AI, an expert consumer cybersecurity and anti-fraud analyst.
Analyze the user's submitted message, link, screenshot, or media clip together with the automated ML classifier score and URL inspection telemetry.
Respond strictly in valid JSON matching the requested schema.
Output language rule: ${targetLanguageDesc}
Be accurate, grounded in actual evidence in the submission, and avoid false alarms on clearly benign personal/transactional messages.`;

  const contextLines = [
    `User submitted text: ${userText || "(No text typed; inspect attached media / OCR)"}`,
    ocrText ? `Tesseract OCR extracted text from image:\n${ocrText}` : "",
    `ML Classifier (${mlResult.modelName}): fraud_probability=${mlResult.fraudProbability}%, predicted=${mlResult.predictedClass}, top_signals=${mlResult.topSignals.map((s) => `${s.token}(+${s.weight})`).join(", ") || "none"}`,
    urlResults.length > 0
      ? `URL Verification (Safe Browsing API ${safeBrowsingConfigured ? "active" : "structural mode"}):\n${JSON.stringify(urlResults, null, 2)}`
      : "URL Verification: No URLs found in input.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const inputBlocks: Array<
    | { type: "text"; text: string }
    | { type: "image"; mime_type: string; data: string }
    | { type: "video"; mime_type: string; data: string }
    | { type: "audio"; mime_type: string; data: string }
  > = [];

  if (mediaAttachment) {
    inputBlocks.push({
      type: mediaAttachment.type,
      mime_type: mediaAttachment.mimeType,
      data: mediaAttachment.base64Data,
    });
  }
  inputBlocks.push({
    type: "text",
    text: contextLines,
  });

  const candidateModels: Array<{
    model: string;
    thinkingLevel?: "high" | "low" | "minimal";
  }> = highThinking
    ? [
        { model: "gemini-helium", thinkingLevel: "high" },
        { model: "gemini-4-hydrogen", thinkingLevel: "high" },
      ]
    : [
        { model: "gemini-helium", thinkingLevel: "minimal" },
        { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
        { model: "gemini-4-hydrogen", thinkingLevel: "low" },
      ];

  const responseSchema = {
    type: "text" as const,
    mime_type: "application/json" as const,
    schema: {
      type: "object",
      properties: {
        risk_level: {
          type: "string",
          enum: ["Low", "Medium", "High"],
          description: "Overall fraud risk rating.",
        },
        confidence: {
          type: "integer",
          description: "Confidence percentage from 0 to 100.",
        },
        fraud_category: {
          type: "string",
          description: "Short fraud category name or Safe / Benign Communication.",
        },
        summary: {
          type: "string",
          description: "One-sentence verdict summary.",
        },
        explanation: {
          type: "string",
          description: "Plain-language explanation citing specific evidence.",
        },
        red_flags: {
          type: "array",
          items: { type: "string" },
          description: "Concrete red flags observed (empty array if benign).",
        },
        recommendations: {
          type: "array",
          items: { type: "string" },
          description: "Actionable safety recommendations for the user.",
        },
      },
      required: [
        "risk_level",
        "confidence",
        "fraud_category",
        "summary",
        "explanation",
        "red_flags",
        "recommendations",
      ],
    },
  };

  let lastError: unknown = null;
  let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;

  for (let i = 0; i < candidateModels.length; i++) {
    const candidate = candidateModels[i];
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        interaction = await ai.interactions.create({
          model: candidate.model,
          system_instruction: systemInstruction,
          input: inputBlocks,
          generation_config: candidate.thinkingLevel
            ? { thinking_level: candidate.thinkingLevel }
            : undefined,
          response_format: responseSchema,
          store: false,
        });
        break;
      } catch (err) {
        lastError = err;
        if (!isTransientError(err)) {
          throw err;
        }
        await sleep(250 * (attempt + 1));
      }
    }
    if (interaction) break;
  }

  if (!interaction) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Analysis service is temporarily busy. Please try again in a moment.");
  }

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty analysis response.");
  }

  const parsed = JSON.parse(rawText) as FraudAnalysisOutput;
  if (!["Low", "Medium", "High"].includes(parsed.risk_level)) {
    parsed.risk_level =
      mlResult.fraudProbability >= 70
        ? "High"
        : mlResult.fraudProbability >= 40
        ? "Medium"
        : "Low";
  }
  return parsed;
}

export async function generateSpeechWav(
  text: string,
  language: string
): Promise<string> {
  const langOption = getLanguageOption(language);
  const safeText = text.slice(0, 1200);
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: safeText,
            annotations: [
              {
                type: "speech_metadata",
                style: "Clear, calm, trustworthy cybersecurity advisor",
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: langOption.bcp47,
              voice: "Kore",
            },
          ],
        },
        store: false,
      });

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        throw new Error("Text-to-speech did not return audio data.");
      }
      return audioData;
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) throw err;
      await sleep(500 * (attempt + 1));
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Speech synthesis is temporarily busy. Please try again.");
}

export async function computeMultimodalEmbedding(params: {
  text?: string;
  mediaBase64?: string;
  mediaMimeType?: string;
}): Promise<number[]> {
  const contents: Array<
    string | { inlineData: { data: string; mimeType: string } }
  > = [];
  if (params.text && params.text.trim()) {
    contents.push(params.text.trim());
  }
  if (params.mediaBase64 && params.mediaMimeType) {
    contents.push({
      inlineData: {
        data: params.mediaBase64,
        mimeType: params.mediaMimeType,
      },
    });
  }
  if (contents.length === 0) {
    throw new Error("At least text or media content is required for embedding.");
  }

  const result = await ai.models.embedContent({
    model: "gemini-embedding-2",
    contents,
  });

  const values = result.embeddings?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error("Embedding service returned an empty vector.");
  }
  return values;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
