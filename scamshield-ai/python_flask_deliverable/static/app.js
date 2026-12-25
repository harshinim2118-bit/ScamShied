const I18N = {
  en: {
    brand: "ScamShield AI",
    auth_subtitle: "Sign in to scan suspicious messages, links, and screenshots.",
    login: "Sign In",
    register: "Register",
    continue: "Continue",
    new_scan: "+ New Scan",
    logout: "Sign Out",
    header_title: "Fraud & Phishing Analyzer",
    upload_img: "Upload Screenshot",
    analyze: "Analyze",
  },
  ta: {
    brand: "ScamShield AI",
    auth_subtitle: "சந்தேகத்திற்கிடமான செய்திகள், இணைப்புகள் மற்றும் ஸ்கிரீன்ஷாட்களை பரிசோதிக்க உள்நுழையவும்.",
    login: "உள்நுழைய",
    register: "பதிவு செய்ய",
    continue: "தொடரவும்",
    new_scan: "+ புதிய பரிசோதனை",
    logout: "வெளியேறு",
    header_title: "மோசடி & பிஷிங் பகுப்பாய்வி",
    upload_img: "ஸ்கிரீன்ஷாட் பதிவேற்றவும்",
    analyze: "பரிசோதி",
  },
};

let currentLang = localStorage.getItem("scamshield_lang") || "en";
let currentTheme = localStorage.getItem("scamshield_theme") || "light";
let authMode = "login";
let activeConvId = null;

function csrfToken() {
  return document.querySelector('meta[name="csrf-token"]').getAttribute("content");
}

function applyTheme() {
  document.documentElement.classList.toggle("dark", currentTheme === "dark");
}

function applyLang() {
  const dict = I18N[currentLang] || I18N.en;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
}

async function apiFetch(url, opts = {}) {
  const headers = new Headers(opts.headers || {});
  if (opts.method && opts.method !== "GET") {
    headers.set("X-CSRFToken", csrfToken());
  }
  const res = await fetch(url, { ...opts, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function renderAnalysisCard(container, analysis) {
  const badge = document.createElement("span");
  badge.className = `risk-badge risk-${analysis.risk_level}`;
  badge.textContent = `${analysis.risk_level} Risk · ${analysis.confidence}%`;

  const cat = document.createElement("h3");
  cat.textContent = analysis.fraud_category;

  const exp = document.createElement("p");
  exp.textContent = analysis.explanation;

  const recTitle = document.createElement("strong");
  recTitle.textContent = currentLang === "ta" ? "பாதுகாப்பு பரிந்துரைகள்:" : "Safety Recommendations:";

  const list = document.createElement("ul");
  (analysis.recommendations || []).forEach((rec) => {
    const li = document.createElement("li");
    li.textContent = rec;
    list.appendChild(li);
  });

  container.append(badge, cat, exp, recTitle, list);
}

async function loadConversations() {
  const data = await apiFetch("/api/conversations");
  const list = document.getElementById("conversation-list");
  list.innerHTML = "";
  data.conversations.forEach((c) => {
    const item = document.createElement("div");
    item.className = "conv-item";
    const title = document.createElement("span");
    title.textContent = c.title;
    item.appendChild(title);
    item.onclick = () => loadMessages(c.id);
    list.appendChild(item);
  });
}

async function loadMessages(convId) {
  activeConvId = convId;
  const data = await apiFetch(`/api/conversations/${convId}/messages`);
  const feed = document.getElementById("chat-feed");
  feed.innerHTML = "";
  data.messages.forEach((m) => {
    const box = document.createElement("div");
    box.className = `msg ${m.role}`;
    if (m.role === "assistant" && m.analysis) {
      renderAnalysisCard(box, m.analysis);
    } else {
      box.textContent = m.content;
    }
    feed.appendChild(box);
  });
}

async function bootstrap() {
  applyTheme();
  applyLang();
  const me = await apiFetch("/api/me");
  if (me.user) {
    document.getElementById("auth-view").classList.add("hidden");
    document.getElementById("app-view").classList.remove("hidden");
    document.getElementById("user-label").textContent = me.user.email;
    await loadConversations();
  }
}

document.getElementById("tab-login").onclick = () => {
  authMode = "login";
  document.getElementById("auth-name").classList.add("hidden");
};
document.getElementById("tab-register").onclick = () => {
  authMode = "register";
  document.getElementById("auth-name").classList.remove("hidden");
};

document.getElementById("auth-form").onsubmit = async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("auth-error");
  errEl.textContent = "";
  try {
    const payload = {
      email: document.getElementById("auth-email").value,
      password: document.getElementById("auth-password").value,
      name: document.getElementById("auth-name").value,
    };
    await apiFetch(authMode === "register" ? "/api/register" : "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    location.reload();
  } catch (err) {
    errEl.textContent = err.message;
  }
};

document.getElementById("scan-form").onsubmit = async (e) => {
  e.preventDefault();
  const form = new FormData();
  form.append("text", document.getElementById("message-input").value);
  form.append("language", currentLang);
  if (activeConvId) form.append("conversation_id", String(activeConvId));
  const file = document.getElementById("image-input").files[0];
  if (file) form.append("image", file);

  const res = await apiFetch("/api/analyze", { method: "POST", body: form });
  activeConvId = res.conversation_id;
  document.getElementById("message-input").value = "";
  document.getElementById("image-input").value = "";
  await loadConversations();
  await loadMessages(activeConvId);
};

document.getElementById("theme-toggle").onclick = () => {
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  localStorage.setItem("scamshield_theme", currentTheme);
  applyTheme();
};
document.getElementById("lang-toggle").onclick = () => {
  currentLang = currentLang === "en" ? "ta" : "en";
  localStorage.setItem("scamshield_lang", currentLang);
  applyLang();
};
document.getElementById("new-chat-btn").onclick = () => {
  activeConvId = null;
  document.getElementById("chat-feed").innerHTML = "";
};
document.getElementById("logout-btn").onclick = async () => {
  await apiFetch("/api/logout", { method: "POST" });
  location.reload();
};
document.getElementById("menu-btn").onclick = () => {
  document.getElementById("sidebar").classList.toggle("open");
};

bootstrap();
