import "dotenv/config";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import JSZip from "jszip";
import { LiveServerMessage, Modality } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";

import { db, generateId, type ScamCorpusPattern } from "./server/db.ts";
import { normalizeLanguageCode } from "./shared/languages.ts";
import {
  AuthenticatedRequest,
  clearSessionCookie,
  extractAuthToken,
  hashPassword,
  requireAuth,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "./server/auth.ts";
import { classifyMessageML } from "./server/mlClassifier.ts";
import { verifyUrls } from "./server/urlScanner.ts";
import { extractTextFromImageBuffer } from "./server/ocrService.ts";
import {
  analyzeFraudWithGemini,
  computeMultimodalEmbedding,
  cosineSimilarity,
  generateSpeechWav,
  liveAi,
} from "./server/geminiService.ts";

const PORT = Number(process.env.PORT) || 3000;
const DELIVERABLE_DIR = path.resolve(process.cwd(), "python_flask_deliverable");

function walkDeliverableFiles(dir: string, baseDir: string): Array<{ path: string; content: string }> {
  const results: Array<{ path: string; content: string }> = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.resolve(dir, entry.name);
    if (!fullPath.startsWith(baseDir + path.sep)) continue;
    if (entry.isDirectory()) {
      results.push(...walkDeliverableFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/");
      results.push({
        path: relPath,
        content: fs.readFileSync(fullPath, "utf8"),
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "35mb" }));

  // Health endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Auth routes
  app.get("/api/auth/me", (req, res) => {
    const token = extractAuthToken(req);
    if (!token) {
      res.json({ user: null });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      clearSessionCookie(res);
      res.json({ user: null });
      return;
    }
    const userRow = db
      .prepare("SELECT id, email, name, preferred_lang FROM users WHERE id = ?")
      .get(payload.uid) as
      | { id: string; email: string; name: string; preferred_lang: string }
      | undefined;

    if (!userRow) {
      clearSessionCookie(res);
      res.json({ user: null });
      return;
    }
    res.json({ user: userRow, token });
  });

  app.post("/api/auth/register", (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const preferredLang = normalizeLanguageCode(req.body?.preferred_lang, "en");

    if (!email || !email.includes("@") || !name || name.length < 2 || password.length < 8) {
      res.status(400).json({
        error: "Please enter a valid name, email address, and a password of at least 8 characters.",
      });
      return;
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    const id = generateId("usr");
    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    db.prepare(
      "INSERT INTO users (id, email, name, password_hash, preferred_lang, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, email, name, passwordHash, preferredLang, createdAt);

    const token = signSessionToken({ id, email, name });
    setSessionCookie(res, token);
    res.status(201).json({
      user: { id, email, name, preferred_lang: preferredLang },
      token,
    });
  });

  app.post("/api/auth/login", (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    const row = db
      .prepare("SELECT id, email, name, password_hash, preferred_lang FROM users WHERE email = ?")
      .get(email) as
      | { id: string; email: string; name: string; password_hash: string; preferred_lang: string }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const token = signSessionToken({ id: row.id, email: row.email, name: row.name });
    setSessionCookie(res, token);
    res.json({
      user: { id: row.id, email: row.email, name: row.name, preferred_lang: row.preferred_lang },
      token,
    });
  });

  app.post("/api/auth/logout", (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.patch("/api/auth/preferences", requireAuth, (req: AuthenticatedRequest, res) => {
    const lang = normalizeLanguageCode(req.body?.preferred_lang, "en");
    db.prepare("UPDATE users SET preferred_lang = ? WHERE id = ?").run(lang, req.user!.id);
    res.json({ ok: true, preferred_lang: lang });
  });

  // Conversations (strictly user-scoped)
  app.get("/api/conversations", requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        "SELECT id, title, last_risk, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC"
      )
      .all(req.user!.id);
    res.json({ conversations: rows });
  });

  app.get("/api/conversations/:id/messages", requireAuth, (req: AuthenticatedRequest, res) => {
    const convId = String(req.params.id || "");
    const conv = db
      .prepare("SELECT id, title, last_risk FROM conversations WHERE id = ? AND user_id = ?")
      .get(convId, req.user!.id);
    if (!conv) {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }

    const rows = db
      .prepare(
        "SELECT id, role, content, input_type, ocr_text, analysis_json, created_at FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC"
      )
      .all(convId, req.user!.id) as Array<{
      id: string;
      role: string;
      content: string;
      input_type: string;
      ocr_text: string | null;
      analysis_json: string | null;
      created_at: string;
    }>;

    res.json({
      conversation: conv,
      messages: rows.map((r) => ({
        id: r.id,
        role: r.role,
        content: r.content,
        inputType: r.input_type,
        ocrText: r.ocr_text,
        analysis: r.analysis_json ? JSON.parse(r.analysis_json) : null,
        createdAt: r.created_at,
      })),
    });
  });

  app.delete("/api/conversations/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const convId = String(req.params.id || "");
    const result = db
      .prepare("DELETE FROM conversations WHERE id = ? AND user_id = ?")
      .run(convId, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    res.json({ ok: true });
  });

  // Core Fraud & Media Analysis Pipeline
  app.post("/api/analyze", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const language = normalizeLanguageCode(req.body?.language, "en");
      const highThinking = Boolean(req.body?.highThinking);
      let conversationId =
        typeof req.body?.conversationId === "string" && req.body.conversationId.trim()
          ? req.body.conversationId.trim()
          : "";

      const media = req.body?.media as
        | { type?: string; mimeType?: string; base64Data?: string; fileName?: string }
        | undefined;

      let mediaAttachment:
        | { type: "image" | "video" | "audio"; mimeType: string; base64Data: string }
        | undefined;
      let ocrText = "";
      let ocrConfidence = 0;
      let inputType: "text" | "image" | "video" | "audio" = "text";

      if (media?.base64Data && media?.mimeType) {
        const cleanBase64 = media.base64Data.includes(",")
          ? media.base64Data.split(",")[1]
          : media.base64Data;
        if (media.type === "image" && media.mimeType.startsWith("image/")) {
          inputType = "image";
          mediaAttachment = { type: "image", mimeType: media.mimeType, base64Data: cleanBase64 };
          try {
            const buffer = Buffer.from(cleanBase64, "base64");
            const ocr = await extractTextFromImageBuffer(buffer);
            ocrText = ocr.text;
            ocrConfidence = ocr.confidence;
          } catch {
            ocrText = "";
          }
        } else if (media.type === "video" && media.mimeType.startsWith("video/")) {
          inputType = "video";
          mediaAttachment = { type: "video", mimeType: media.mimeType, base64Data: cleanBase64 };
        } else if (media.type === "audio" && media.mimeType.startsWith("audio/")) {
          inputType = "audio";
          mediaAttachment = { type: "audio", mimeType: media.mimeType, base64Data: cleanBase64 };
        } else {
          res.status(400).json({ error: "Unsupported media format." });
          return;
        }
      }

      const combinedText = [userText, ocrText].filter(Boolean).join("\n").trim();
      if (!combinedText && !mediaAttachment) {
        res.status(400).json({
          error: "Please provide a suspicious message, URL, screenshot, or media clip.",
        });
        return;
      }

      const mlResult = classifyMessageML(combinedText);
      const urlReport = await verifyUrls(combinedText);
      const geminiResult = await analyzeFraudWithGemini({
        userText,
        ocrText,
        mlResult,
        urlResults: urlReport.urls,
        safeBrowsingConfigured: urlReport.safeBrowsingConfigured,
        language,
        highThinking,
        mediaAttachment,
      });

      const fullAnalysis = {
        ...geminiResult,
        ml: mlResult,
        urls: urlReport.urls,
        safeBrowsingConfigured: urlReport.safeBrowsingConfigured,
        ocrText: ocrText || undefined,
        ocrConfidence: ocrText ? ocrConfidence : undefined,
        highThinking,
      };

      const now = new Date().toISOString();
      if (conversationId) {
        const existingConv = db
          .prepare("SELECT id FROM conversations WHERE id = ? AND user_id = ?")
          .get(conversationId, req.user!.id);
        if (!existingConv) {
          res.status(404).json({ error: "Conversation not found." });
          return;
        }
      } else {
        conversationId = generateId("conv");
        const fallbackLabel =
          media?.fileName || (inputType === "image" ? "Screenshot Scan" : "Media Scan");
        const rawTitle = (userText || ocrText || fallbackLabel).replace(/\s+/g, " ").trim();
        const title = rawTitle.length > 52 ? `${rawTitle.slice(0, 49)}...` : rawTitle;
        db.prepare(
          "INSERT INTO conversations (id, user_id, title, last_risk, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
        ).run(conversationId, req.user!.id, title, fullAnalysis.risk_level, now, now);
      }

      const userMsgId = generateId("msg");
      const assistantMsgId = generateId("msg");
      const storedUserContent =
        userText ||
        (media?.fileName ? `[Uploaded ${inputType}: ${media.fileName}]` : `[Uploaded ${inputType}]`);

      db.prepare(
        "INSERT INTO messages (id, conversation_id, user_id, role, content, input_type, ocr_text, analysis_json, created_at) VALUES (?, ?, ?, 'user', ?, ?, ?, NULL, ?)"
      ).run(
        userMsgId,
        conversationId,
        req.user!.id,
        storedUserContent,
        inputType,
        ocrText || null,
        now
      );

      db.prepare(
        "INSERT INTO messages (id, conversation_id, user_id, role, content, input_type, ocr_text, analysis_json, created_at) VALUES (?, ?, ?, 'assistant', ?, 'text', NULL, ?, ?)"
      ).run(
        assistantMsgId,
        conversationId,
        req.user!.id,
        fullAnalysis.summary,
        JSON.stringify(fullAnalysis),
        new Date(Date.now() + 5).toISOString()
      );

      db.prepare(
        "UPDATE conversations SET last_risk = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(fullAnalysis.risk_level, now, conversationId, req.user!.id);

      res.json({
        conversationId,
        userMessage: {
          id: userMsgId,
          role: "user",
          content: storedUserContent,
          inputType,
          ocrText: ocrText || null,
          analysis: null,
          createdAt: now,
        },
        assistantMessage: {
          id: assistantMsgId,
          role: "assistant",
          content: fullAnalysis.summary,
          inputType: "text",
          ocrText: null,
          analysis: fullAnalysis,
          createdAt: now,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to analyze submission.";
      res.status(500).json({ error: message });
    }
  });

  // Text-to-Speech via Gemini 3.8 Flash Lite TTS
  app.post("/api/tts", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const language = normalizeLanguageCode(req.body?.language, "en");
      if (!text) {
        res.status(400).json({ error: "Text is required for speech synthesis." });
        return;
      }
      const audioBase64 = await generateSpeechWav(text, language);
      res.json({ audioBase64, mimeType: "audio/wav" });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Speech synthesis failed.";
      res.status(500).json({ error: message });
    }
  });

  // Semantic Scam Similarity Search via Gemini Embedding 2
  app.post("/api/similarity-search", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const queryText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const mediaBase64 = typeof req.body?.mediaBase64 === "string" ? req.body.mediaBase64 : undefined;
      const mediaMimeType =
        typeof req.body?.mediaMimeType === "string" ? req.body.mediaMimeType : undefined;

      if (!queryText && !mediaBase64) {
        res.status(400).json({ error: "Enter text or upload an image/audio sample to match." });
        return;
      }

      const cleanBase64 = mediaBase64?.includes(",") ? mediaBase64.split(",")[1] : mediaBase64;
      const queryVec = await computeMultimodalEmbedding({
        text: queryText,
        mediaBase64: cleanBase64,
        mediaMimeType,
      });

      const patterns = db
        .prepare("SELECT id, category, risk_level, title, sample_text, language, embedding_json FROM scam_corpus")
        .all() as unknown as ScamCorpusPattern[];

      const updateEmbedStmt = db.prepare("UPDATE scam_corpus SET embedding_json = ? WHERE id = ?");

      const scored: Array<{
        id: string;
        category: string;
        risk_level: string;
        title: string;
        sample_text: string;
        language: string;
        similarity: number;
      }> = [];

      for (const pat of patterns) {
        let vec: number[];
        if (pat.embedding_json) {
          vec = JSON.parse(pat.embedding_json) as number[];
        } else {
          vec = await computeMultimodalEmbedding({ text: `${pat.title}\n${pat.sample_text}` });
          updateEmbedStmt.run(JSON.stringify(vec), pat.id);
        }
        const sim = cosineSimilarity(queryVec, vec);
        scored.push({
          id: pat.id,
          category: pat.category,
          risk_level: pat.risk_level,
          title: pat.title,
          sample_text: pat.sample_text,
          language: pat.language,
          similarity: Math.round(Math.max(0, Math.min(1, sim)) * 100),
        });
      }

      scored.sort((a, b) => b.similarity - a.similarity);
      res.json({ matches: scored.slice(0, 6) });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Semantic similarity search failed.";
      res.status(500).json({ error: message });
    }
  });

  // Deliverable Explorer & ZIP export (reads real files from python_flask_deliverable/)
  app.get("/api/deliverable/files", requireAuth, (_req, res) => {
    const files = walkDeliverableFiles(DELIVERABLE_DIR, DELIVERABLE_DIR);
    res.json({ files });
  });

  app.get("/api/deliverable/zip", requireAuth, async (_req, res) => {
    const files = walkDeliverableFiles(DELIVERABLE_DIR, DELIVERABLE_DIR);
    const zip = new JSZip();
    const root = zip.folder("scamshield-ai-flask");
    for (const f of files) {
      root?.file(f.path, f.content);
    }
    const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="scamshield-ai-flask.zip"');
    res.send(buf);
  });

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = http.createServer(app);

  // WebSocket bridge for Live Speech-to-Speech Translation (gemini-4-live-translate)
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (reqUrl.pathname !== "/ws/live-translate") {
      return; // Let Vite or other handlers handle non-translate paths
    }

    // Verify user session via token query param or cookie
    let token = reqUrl.searchParams.get("token");
    if (!token && req.headers.cookie) {
      for (const part of req.headers.cookie.split(";")) {
        const eq = part.indexOf("=");
        if (eq > 0 && part.slice(0, eq).trim() === SESSION_COOKIE_NAME) {
          token = decodeURIComponent(part.slice(eq + 1).trim());
        }
      }
    }
    const sessionUser = token ? verifySessionToken(token) : null;
    if (!sessionUser) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (clientWs) => {
      wss.emit("connection", clientWs, req, reqUrl);
    });
  });

  wss.on("connection", async (clientWs: WebSocket, _req: http.IncomingMessage, reqUrl: URL) => {
    const targetLang = normalizeLanguageCode(reqUrl.searchParams.get("target"), "ta");
    const rawSource = reqUrl.searchParams.get("source");
    const sourceLang =
      rawSource && rawSource !== "auto" ? normalizeLanguageCode(rawSource, "auto") : "auto";
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    try {
      liveSession = await liveAi.live.connect({
        model: "gemini-4-live-translate",
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode: targetLang,
            echoTargetLanguage: false,
          },
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
          },
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ ready: true, sourceLang, targetLang }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : "Live translation connection error.",
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } catch (err: unknown) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: err instanceof Error ? err.message : "Could not start live translation session.",
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on("message", (raw) => {
      if (!liveSession) return;
      try {
        const parsed = JSON.parse(raw.toString()) as { audio?: string };
        if (parsed.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: "audio/pcm;rate=16000" },
          });
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on("close", () => {
      try {
        liveSession?.close();
      } catch {
        // Ignore close error
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`ScamShield AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
