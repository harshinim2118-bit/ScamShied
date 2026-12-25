import type {
  ChatMessage,
  Conversation,
  DeliverableFile,
  Language,
  SimilarityMatch,
  User,
} from "./types.ts";

// In-memory session token (never persisted to localStorage/sessionStorage)
let memoryToken: string | null = null;

export function setInMemoryToken(token: string | null): void {
  memoryToken = token;
}

export function getInMemoryToken(): string | null {
  return memoryToken;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set("X-Requested-With", "ScamShield");
  if (memoryToken) {
    headers.set("Authorization", `Bearer ${memoryToken}`);
  }
  if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      typeof payload?.error === "string"
        ? payload.error
        : `Request failed (${response.status})`;
    throw new Error(errMsg);
  }
  return payload as T;
}

export async function fetchCurrentUser(): Promise<User | null> {
  const data = await apiRequest<{ user: User | null; token?: string }>("/api/auth/me");
  if (data.token) {
    setInMemoryToken(data.token);
  }
  return data.user;
}

export async function registerAccount(params: {
  name: string;
  email: string;
  password: string;
  preferred_lang: Language;
}): Promise<User> {
  const data = await apiRequest<{ user: User; token: string }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(params),
  });
  setInMemoryToken(data.token);
  return data.user;
}

export async function loginAccount(params: {
  email: string;
  password: string;
}): Promise<User> {
  const data = await apiRequest<{ user: User; token: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(params),
  });
  setInMemoryToken(data.token);
  return data.user;
}

export async function logoutAccount(): Promise<void> {
  await apiRequest<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
  setInMemoryToken(null);
}

export async function updateLanguagePreference(preferred_lang: Language): Promise<void> {
  await apiRequest<{ ok: boolean }>("/api/auth/preferences", {
    method: "PATCH",
    body: JSON.stringify({ preferred_lang }),
  });
}

export async function fetchConversations(): Promise<Conversation[]> {
  const data = await apiRequest<{ conversations: Conversation[] }>("/api/conversations");
  return data.conversations;
}

export async function fetchConversationMessages(
  conversationId: string
): Promise<ChatMessage[]> {
  const data = await apiRequest<{ messages: ChatMessage[] }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`
  );
  return data.messages;
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" }
  );
}

export async function analyzeSubmission(params: {
  text: string;
  conversationId?: string | null;
  language: Language;
  highThinking: boolean;
  media?: {
    type: "image" | "video" | "audio";
    mimeType: string;
    base64Data: string;
    fileName: string;
  };
}): Promise<{
  conversationId: string;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
}> {
  return apiRequest("/api/analyze", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function synthesizeTts(
  text: string,
  language: Language
): Promise<{ audioBase64: string; mimeType: string }> {
  return apiRequest("/api/tts", {
    method: "POST",
    body: JSON.stringify({ text, language }),
  });
}

export async function runSimilaritySearch(params: {
  text?: string;
  mediaBase64?: string;
  mediaMimeType?: string;
}): Promise<SimilarityMatch[]> {
  const data = await apiRequest<{ matches: SimilarityMatch[] }>(
    "/api/similarity-search",
    {
      method: "POST",
      body: JSON.stringify(params),
    }
  );
  return data.matches;
}

export async function fetchDeliverableFiles(): Promise<DeliverableFile[]> {
  const data = await apiRequest<{ files: DeliverableFile[] }>(
    "/api/deliverable/files"
  );
  return data.files;
}

export async function downloadDeliverableZip(): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set("Authorization", `Bearer ${memoryToken}`);
  }
  const res = await fetch("/api/deliverable/zip", {
    headers,
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to download source archive.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "scamshield-ai-flask.zip";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
