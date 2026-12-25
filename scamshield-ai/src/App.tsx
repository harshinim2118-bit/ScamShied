import React, { useEffect, useRef, useState } from "react";
import {
  Brain,
  Code2,
  Image as ImageIcon,
  LogOut,
  Menu,
  MessageSquarePlus,
  Mic,
  Moon,
  Paperclip,
  Search,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import {
  analyzeSubmission,
  deleteConversation,
  fetchConversationMessages,
  fetchConversations,
  fetchCurrentUser,
  logoutAccount,
  updateLanguagePreference,
} from "./api.ts";
import { AnalysisCard } from "./components/AnalysisCard.tsx";
import { AlertCardStudio } from "./components/AlertCardStudio.tsx";
import { AuthScreen } from "./components/AuthScreen.tsx";
import { DeliverableView } from "./components/DeliverableView.tsx";
import { LanguageSelect } from "./components/LanguageSelect.tsx";
import { LiveTranslateView } from "./components/LiveTranslateView.tsx";
import { SimilaritySearchView } from "./components/SimilaritySearchView.tsx";
import { getSamplePrompts, getTranslations } from "./i18n.ts";
import { normalizeLanguageCode } from "../shared/languages.ts";
import type {
  ChatMessage,
  Conversation,
  FraudAnalysis,
  Language,
  ThemeMode,
  User,
  WorkspaceTab,
} from "./types.ts";

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("scamshield_theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem("scamshield_lang");
    return normalizeLanguageCode(saved, "en");
  });

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [inputText, setInputText] = useState("");
  const [highThinking, setHighThinking] = useState(false);
  const [attachedMedia, setAttachedMedia] = useState<{
    type: "image" | "video" | "audio";
    mimeType: string;
    base64Data: string;
    fileName: string;
  } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [posterSeed, setPosterSeed] = useState<FraudAnalysis | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const t = getTranslations(language);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("scamshield_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("scamshield_lang", language);
  }, [language]);

  useEffect(() => {
    fetchCurrentUser()
      .then((u) => {
        setUser(u);
        if (u?.preferred_lang) {
          setLanguage(normalizeLanguageCode(u.preferred_lang, "en"));
        }
      })
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  const refreshConversations = async () => {
    try {
      const list = await fetchConversations();
      setConversations(list);
    } catch {
      // handled on next request
    }
  };

  useEffect(() => {
    if (user) {
      void refreshConversations();
    } else {
      setConversations([]);
      setMessages([]);
      setActiveConvId(null);
    }
  }, [user]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, analyzing]);

  const handleSelectLanguage = (nextCode: string) => {
    const next = normalizeLanguageCode(nextCode, "en");
    setLanguage(next);
    if (user) {
      void updateLanguagePreference(next).catch(() => {});
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleSelectConversation = async (convId: string) => {
    setActiveTab("chat");
    setActiveConvId(convId);
    setSidebarOpen(false);
    setLoadingMessages(true);
    setChatError(null);
    try {
      const msgs = await fetchConversationMessages(convId);
      setMessages(msgs);
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : "Could not load conversation.");
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleDeleteConversation = async (
    e: React.MouseEvent,
    convId: string
  ) => {
    e.stopPropagation();
    try {
      await deleteConversation(convId);
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      await refreshConversations();
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : "Failed to delete conversation.");
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const mime = file.type || "application/octet-stream";
    let type: "image" | "video" | "audio" = "image";
    if (mime.startsWith("video/")) type = "video";
    else if (mime.startsWith("audio/")) type = "audio";
    else if (!mime.startsWith("image/")) {
      setChatError("Please upload an image, video, or audio file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachedMedia({
          type,
          mimeType: mime,
          base64Data: reader.result,
          fileName: file.name,
        });
        setChatError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !attachedMedia) return;

    setAnalyzing(true);
    setChatError(null);
    try {
      const res = await analyzeSubmission({
        text: inputText.trim(),
        conversationId: activeConvId,
        language,
        highThinking,
        media: attachedMedia || undefined,
      });

      setActiveConvId(res.conversationId);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setInputText("");
      setAttachedMedia(null);
      await refreshConversations();
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLogout = async () => {
    await logoutAccount();
    setUser(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-sm">
        Loading ScamShield AI...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        language={language}
        theme={theme}
        onSelectLanguage={handleSelectLanguage}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={(u) => {
          setUser(u);
          if (u.preferred_lang) {
            setLanguage(normalizeLanguageCode(u.preferred_lang, "en"));
          }
        }}
      />
    );
  }

  const navTabs: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "chat", label: t.tabChat, icon: <ShieldCheck className="w-4 h-4 shrink-0" /> },
    { id: "similarity", label: t.tabSimilarity, icon: <Search className="w-4 h-4 shrink-0" /> },
    { id: "translate", label: t.tabTranslate, icon: <Mic className="w-4 h-4 shrink-0" /> },
    { id: "poster", label: t.tabPoster, icon: <ImageIcon className="w-4 h-4 shrink-0" /> },
    { id: "code", label: t.tabCode, icon: <Code2 className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <div className="h-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 md:hidden"
        />
      )}

      {/* Left Sidebar (264px) */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-[264px] shrink-0 flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <span className="font-display text-base font-semibold tracking-tight">
              {t.brand}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Workspace Navigation */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab("chat");
              setActiveConvId(null);
              setMessages([]);
              setChatError(null);
              setSidebarOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap cursor-pointer mb-2"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" />
            <span>{t.newScan}</span>
          </button>

          {navTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.icon}
              <span className="truncate">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Conversation History */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          <div className="px-2 pb-1.5 text-xs font-medium text-slate-400 dark:text-slate-500">
            {t.conversations}
          </div>
          {conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.noConversations}
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => handleSelectConversation(conv.id)}
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                  activeConvId === conv.id && activeTab === "chat"
                    ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate">{conv.title}</div>
                  {conv.last_risk && (
                    <div
                      className={`text-[11px] mt-0.5 ${
                        conv.last_risk === "High"
                          ? "text-red-600 dark:text-red-400"
                          : conv.last_risk === "Medium"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {t.riskLabels[conv.last_risk]}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(e, conv.id)}
                  aria-label="Delete scan"
                  className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Account Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
              {user.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title={t.signOut}
            className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              {navTabs.find((x) => x.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSelect
              value={language}
              onChange={handleSelectLanguage}
              compact
              ariaLabel="Select language"
            />
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle theme"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          </div>
        </header>

        {/* Active View */}
        {activeTab === "chat" ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
              <div className="max-w-3xl mx-auto space-y-6">
                {loadingMessages ? (
                  <div className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                    Loading scan history...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-10 space-y-8">
                    <div className="space-y-3">
                      <h1
                        className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight"
                        style={{ textWrap: "balance" }}
                      >
                        {t.welcomeTitle}
                      </h1>
                      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                        {t.welcomeSubtitle}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {t.trySampleLabel}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {getSamplePrompts(language).map((sample, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setInputText(sample.text)}
                            className="p-4 text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-600/50 dark:hover:border-blue-500/50 transition-colors cursor-pointer space-y-1.5"
                          >
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">
                              {sample.label}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
                              {sample.text}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((msg) =>
                    msg.role === "user" ? (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-slate-900 text-white dark:bg-slate-800 text-sm leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </div>
                      </div>
                    ) : msg.analysis ? (
                      <AnalysisCard
                        key={msg.id}
                        analysis={msg.analysis}
                        language={language}
                        onExportAlertCard={(a) => {
                          setPosterSeed(a);
                          setActiveTab("poster");
                        }}
                      />
                    ) : (
                      <div
                        key={msg.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
                      >
                        {msg.content}
                      </div>
                    )
                  )
                )}

                {analyzing && (
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-600 dark:text-slate-400">
                    {t.analyzing}
                  </div>
                )}

                {chatError && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
                  >
                    {chatError}
                  </div>
                )}
                <div ref={feedEndRef} />
              </div>
            </div>

            {/* Chat Composer */}
            <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 py-4">
              <form
                onSubmit={handleAnalyze}
                className="max-w-3xl mx-auto space-y-3"
              >
                {attachedMedia && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                    <span className="truncate font-medium">
                      {attachedMedia.fileName} ({attachedMedia.type})
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachedMedia(null)}
                      className="p-1 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <textarea
                  rows={2}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleAnalyze(e);
                    }
                  }}
                  placeholder={t.composerPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{t.attachMedia}</span>
                      <input
                        type="file"
                        accept="image/*,video/*,audio/*"
                        onChange={handleFilePick}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setHighThinking((v) => !v)}
                      title={t.deepThinkingHint}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                        highThinking
                          ? "bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <Brain className="w-3.5 h-3.5" />
                      <span>{t.deepThinking}</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={analyzing || (!inputText.trim() && !attachedMedia)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{analyzing ? t.analyzing : t.analyzeBtn}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            {activeTab === "similarity" && (
              <SimilaritySearchView language={language} />
            )}
            {activeTab === "translate" && (
              <LiveTranslateView language={language} />
            )}
            {activeTab === "poster" && (
              <AlertCardStudio language={language} seedAnalysis={posterSeed} />
            )}
            {activeTab === "code" && <DeliverableView language={language} />}
          </div>
        )}
      </div>
    </div>
  );
}
