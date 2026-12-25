import type { Language, RiskLevel } from "./types.ts";

export const TRANSLATIONS: Record<
  string,
  {
    brand: string;
    tagline: string;
    signIn: string;
    register: string;
    fullName: string;
    email: string;
    password: string;
    passwordHint: string;
    continueBtn: string;
    signingIn: string;
    authFooterNote: string;
    newScan: string;
    conversations: string;
    noConversations: string;
    signOut: string;
    tabChat: string;
    tabSimilarity: string;
    tabTranslate: string;
    tabPoster: string;
    tabCode: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    trySampleLabel: string;
    composerPlaceholder: string;
    attachMedia: string;
    deepThinking: string;
    deepThinkingHint: string;
    analyzeBtn: string;
    analyzing: string;
    riskLabels: Record<RiskLevel, string>;
    confidenceLabel: string;
    categoryLabel: string;
    explanationLabel: string;
    redFlagsLabel: string;
    recommendationsLabel: string;
    mlScoreLabel: string;
    urlCheckLabel: string;
    ocrLabel: string;
    listenBtn: string;
    listeningBtn: string;
    pauseAudio: string;
    resumeAudio: string;
    stopAudio: string;
    createAlertCard: string;
    safeBrowsingActive: string;
    safeBrowsingStructural: string;
    noThreats: string;
    flaggedThreat: string;
    similarityTitle: string;
    similarityDesc: string;
    similarityPlaceholder: string;
    runMatchBtn: string;
    matchingBtn: string;
    matchScoreLabel: string;
    translateTitle: string;
    translateDesc: string;
    sourceLangLabel: string;
    targetLangLabel: string;
    swapLangsLabel: string;
    autoDetectLabel: string;
    startMicBtn: string;
    stopMicBtn: string;
    micReady: string;
    micIdle: string;
    youSaid: string;
    translatedSpeech: string;
    posterTitle: string;
    posterDesc: string;
    posterHeadline: string;
    posterBody: string;
    resolutionLabel: string;
    downloadPoster: string;
    codeTitle: string;
    codeDesc: string;
    downloadZip: string;
    copyFile: string;
    copied: string;
    deleteConfirm: string;
  }
> = {
  en: {
    brand: "ScamShield AI",
    tagline: "Verify suspicious messages, links, screenshots, and media before you click.",
    signIn: "Sign In",
    register: "Create Account",
    fullName: "Full Name",
    email: "Email Address",
    password: "Password",
    passwordHint: "Minimum 8 characters",
    continueBtn: "Continue to ScamShield",
    signingIn: "Verifying...",
    authFooterNote: "Your scan history is private and isolated to your account.",
    newScan: "New Scan",
    conversations: "Recent Scans",
    noConversations: "No scans yet. Paste a suspicious message or upload a screenshot to begin.",
    signOut: "Sign Out",
    tabChat: "Threat Analyzer",
    tabSimilarity: "Scam Matcher",
    tabTranslate: "Live Voice Translate",
    tabPoster: "Alert Card Studio",
    tabCode: "Flask Code & Deploy",
    welcomeTitle: "Check a suspicious message, link, or screenshot",
    welcomeSubtitle:
      "ScamShield combines ML classification, Tesseract OCR, URL inspection, and Gemini reasoning to surface fraud risks in seconds.",
    trySampleLabel: "Test with realistic examples",
    composerPlaceholder:
      "Paste an SMS, WhatsApp forward, phishing email, job offer, or URL...",
    attachMedia: "Attach Image / Video",
    deepThinking: "Deep Reasoning",
    deepThinkingHint: "Uses high-depth analysis for subtle social engineering",
    analyzeBtn: "Analyze Risk",
    analyzing: "Scanning...",
    riskLabels: {
      Low: "Low Risk",
      Medium: "Medium Risk",
      High: "High Risk",
    },
    confidenceLabel: "Confidence",
    categoryLabel: "Category",
    explanationLabel: "Why it was rated this way",
    redFlagsLabel: "Detected Red Flags",
    recommendationsLabel: "Safety Recommendations",
    mlScoreLabel: "ML Classifier Score",
    urlCheckLabel: "URL Verification",
    ocrLabel: "Extracted Screenshot Text (OCR)",
    listenBtn: "Listen Aloud",
    listeningBtn: "Generating Audio...",
    pauseAudio: "Pause",
    resumeAudio: "Resume",
    stopAudio: "Stop",
    createAlertCard: "Export Alert Card",
    safeBrowsingActive: "Safe Browsing API",
    safeBrowsingStructural: "Structural URL Audit",
    noThreats: "No known malware match",
    flaggedThreat: "Flagged",
    similarityTitle: "Semantic Scam Pattern Matcher",
    similarityDesc:
      "Compare any suspicious text or screenshot against known fraud signatures using multimodal embeddings.",
    similarityPlaceholder: "Paste suspicious text or upload an image/audio sample...",
    runMatchBtn: "Find Matching Patterns",
    matchingBtn: "Matching...",
    matchScoreLabel: "Similarity",
    translateTitle: "Live Voice Fraud Interpreter",
    translateDesc:
      "Choose your spoken and target languages to translate scam warnings or suspicious call transcripts in real time across 25+ languages.",
    sourceLangLabel: "Spoken language",
    targetLangLabel: "Translate speech into",
    swapLangsLabel: "Swap languages",
    autoDetectLabel: "Auto-detect",
    startMicBtn: "Start Live Translation",
    stopMicBtn: "Stop Session",
    micReady: "Listening & translating live",
    micIdle: "Microphone inactive",
    youSaid: "Spoken Input Transcript",
    translatedSpeech: "Translated Voice Output",
    posterTitle: "Scam Awareness Alert Card Studio",
    posterDesc:
      "Generate crisp, high-resolution warning graphics in 1K, 2K, or 4K to warn family or colleagues.",
    posterHeadline: "Warning Headline",
    posterBody: "Key Red Flags & Action",
    resolutionLabel: "Export Resolution",
    downloadPoster: "Download PNG",
    codeTitle: "Complete Python & Flask Source Code + Deployment Guide",
    codeDesc:
      "Inspect every deliverable file (Flask, Scikit-learn, Tesseract OCR, Safe Browsing, SQLite, HTML/CSS/JS) or download the complete runnable project.",
    downloadZip: "Download Full ZIP",
    copyFile: "Copy File",
    copied: "Copied",
    deleteConfirm: "Delete this scan conversation permanently?",
  },
  ta: {
    brand: "ScamShield AI",
    tagline: "சந்தேகத்திற்கிடமான செய்திகள், இணைப்புகள் மற்றும் ஸ்கிரீன்ஷாட்களை கிளிக் செய்யும் முன் பரிசோதிக்கவும்.",
    signIn: "உள்நுழைய",
    register: "கணக்கு உருவாக்க",
    fullName: "முழு பெயர்",
    email: "மின்னஞ்சல் முகவரி",
    password: "கடவுச்சொல்",
    passwordHint: "குறைந்தது 8 எழுத்துக்கள்",
    continueBtn: "தொடரவும்",
    signingIn: "சரிபார்க்கிறது...",
    authFooterNote: "உங்கள் பரிசோதனை வரலாறு உங்கள் கணக்கிற்கு மட்டுமே தனிப்பட்டதாக சேமிக்கப்படும்.",
    newScan: "புதிய பரிசோதனை",
    conversations: "சமீபத்திய பரிசோதனைகள்",
    noConversations: "இதுவரை பரிசோதனைகள் இல்லை. சந்தேக செய்தியை உள்ளிடவும் அல்லது ஸ்கிரீன்ஷாட் பதிவேற்றவும்.",
    signOut: "வெளியேறு",
    tabChat: "மோசடி பகுப்பாய்வி",
    tabSimilarity: "ஒற்றுமை தேடல்",
    tabTranslate: "நேரடி குரல் மொழிபெயர்ப்பு",
    tabPoster: "விழிப்புணர்வு அட்டை",
    tabCode: "Flask மூலக் குறியீடு",
    welcomeTitle: "சந்தேகத்திற்குரிய செய்தி, லிங்க் அல்லது ஸ்கிரீன்ஷாட்டை பரிசோதிக்கவும்",
    welcomeSubtitle:
      "ScamShield AI இயந்திர கற்றல், Tesseract OCR, URL சரிபார்ப்பு மற்றும் Gemini பகுப்பாய்வை இணைத்து ஆபத்து அளவை கணக்கிடுகிறது.",
    trySampleLabel: "மாதிரி செய்திகளை சோதிக்கவும்",
    composerPlaceholder:
      "SMS, WhatsApp செய்தி, மின்னஞ்சல், வேலை வாய்ப்பு அல்லது URL இணைப்பை இங்கே ஒட்டவும்...",
    attachMedia: "படம் / வீடியோ இணைக்க",
    deepThinking: "ஆழமான பகுப்பாய்வு",
    deepThinkingHint: "சிக்கலான மோசடிகளுக்கு ஆழமான சிந்தனை முறையை பயன்படுத்தும்",
    analyzeBtn: "ஆபத்தை பரிசோதி",
    analyzing: "பரிசோதிக்கிறது...",
    riskLabels: {
      Low: "குறைந்த ஆபத்து",
      Medium: "நடுத்தர ஆபத்து",
      High: "அதிக ஆபத்து",
    },
    confidenceLabel: "நம்பகத்தன்மை",
    categoryLabel: "வகை",
    explanationLabel: "விரிவான விளக்கம்",
    redFlagsLabel: "கண்டறியப்பட்ட எச்சரிக்கை அறிகுறிகள்",
    recommendationsLabel: "பாதுகாப்பு பரிந்துரைகள்",
    mlScoreLabel: "ML மோசடி மதிப்பெண்",
    urlCheckLabel: "URL இணைப்பு சரிபார்ப்பு",
    ocrLabel: "படத்திலிருந்து எடுக்கப்பட்ட உரை (OCR)",
    listenBtn: "குரலில் கேட்கவும்",
    listeningBtn: "ஒலி உருவாக்குகிறது...",
    pauseAudio: "இடைநிறுத்து",
    resumeAudio: "தொடர்க",
    stopAudio: "நிறுத்து",
    createAlertCard: "எச்சரிக்கை அட்டை உருவாக்கு",
    safeBrowsingActive: "Safe Browsing API",
    safeBrowsingStructural: "இணைப்பு கட்டமைப்பு ஆய்வு",
    noThreats: "தீம்பொருள் பதிவு இல்லை",
    flaggedThreat: "அபாயகரமானது",
    similarityTitle: "மோசடி மாதிரி ஒற்றுமை தேடல்",
    similarityDesc:
      "அறியப்பட்ட மோசடி வடிவங்களுடன் உங்கள் செய்தி அல்லது படத்தை ஒப்பிட்டு பார்க்கவும்.",
    similarityPlaceholder: "சந்தேக உரையை உள்ளிடவும் அல்லது படம்/ஒலி பதிவேற்றவும்...",
    runMatchBtn: "ஒற்றுமைகளை தேடு",
    matchingBtn: "தேடுகிறது...",
    matchScoreLabel: "ஒற்றுமை",
    translateTitle: "நேரடி குரல் மொழிபெயர்ப்பு",
    translateDesc:
      "25-க்கும் மேற்பட்ட மொழிகளில் பேசவும், மோசடி எச்சரிக்கைகளை உடனுக்குடன் குரலாக மொழிபெயர்க்கவும்.",
    sourceLangLabel: "பேசும் மொழி",
    targetLangLabel: "மொழிபெயர்க்க வேண்டிய மொழி",
    swapLangsLabel: "மொழிகளை மாற்றவும்",
    autoDetectLabel: "தானாக கண்டறி",
    startMicBtn: "நேரடி மொழிபெயர்ப்பை தொடங்கு",
    stopMicBtn: "நிறுத்து",
    micReady: "குரலை கேட்டு மொழிபெயர்க்கிறது",
    micIdle: "மைக்ரோஃபோன் இயக்கப்படவில்லை",
    youSaid: "நீங்கள் பேசியது",
    translatedSpeech: "மொழிபெயர்க்கப்பட்ட குரல்",
    posterTitle: "விழிப்புணர்வு எச்சரிக்கை அட்டை",
    posterDesc:
      "குடும்பம் மற்றும் நண்பர்களை எச்சரிக்க 1K, 2K அல்லது 4K தரத்தில் விழிப்புணர்வு படத்தை உருவாக்கவும்.",
    posterHeadline: "எச்சரிக்கை தலைப்பு",
    posterBody: "முக்கிய அறிகுறிகள் & பாதுகாப்பு",
    resolutionLabel: "படத்தின் தரம்",
    downloadPoster: "PNG பதிவிறக்கு",
    codeTitle: "முழு Python & Flask மூலக் குறியீடு + வெளியீட்டு வழிகாட்டி",
    codeDesc:
      "Flask, Scikit-learn, Tesseract OCR, Safe Browsing, SQLite மற்றும் HTML/CSS/JS கோப்புகளை பார்க்கவும் அல்லது ZIP ஆக பதிவிறக்கவும்.",
    downloadZip: "முழு ZIP பதிவிறக்கு",
    copyFile: "நகலெடு",
    copied: "நகலெடுக்கப்பட்டது",
    deleteConfirm: "இந்த பரிசோதனை உரையாடலை நிரந்தரமாக நீக்கவா?",
  },
};

export function getTranslations(lang: Language) {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.en;
}

export const SAMPLE_SCAM_PROMPTS: Record<
  string,
  Array<{ label: string; text: string }>
> = {
  en: [
    {
      label: "Bank KYC Phishing SMS",
      text: "URGENT: Your SBI YONO account & PAN KYC is suspended today. Click http://sbi-kyc-update.xyz/verify and confirm your OTP immediately to avoid permanent block.",
    },
    {
      label: "Fake Telegram Job Offer",
      text: "Hi! I am Priya from Amazon HR. Earn Rs 4,500–8,000 daily working 30 mins from home liking videos. Join https://t.me/amazon_vip_tasks and pay Rs 500 refundable fee to start.",
    },
    {
      label: "Legitimate Bank Debit SMS",
      text: "Your A/c XX4821 is debited for INR 320.00 on 19-Dec-26 via UPI. Available balance: INR 14,890.50. If not done by you, call official helpline 1800-425-3800.",
    },
  ],
  ta: [
    {
      label: "வங்கி KYC மோசடி SMS",
      text: "அவசர அறிவிப்பு: உங்கள் வங்கி கணக்கு மற்றும் ஆதார் KYC இன்று இரவு 9 மணிக்குள் முடக்கப்படும். உடனே http://bank-kyc-alert.xyz/login கிளிக் செய்து உங்கள் OTP எண்ணை பதிவு செய்யவும்.",
    },
    {
      label: "போலி வீட்டு வேலை வாய்ப்பு",
      text: "வீட்டிலிருந்தே தினமும் ரூ.5,000 சம்பாதிக்கலாம்! YouTube வீடியோக்களுக்கு லைக் போட்டு பணம் பெற எங்கள் Telegram குழுவில் இணைந்து ரூ.500 முன்பணம் செலுத்தவும்.",
    },
    {
      label: "சாதாரண வங்கி வரவு செய்தி",
      text: "உங்கள் வங்கி கணக்கு XX4821-ல் ரூ.750.00 UPI மூலம் வரவு வைக்கப்பட்டுள்ளது. தற்போதைய இருப்பு ரூ.12,450.00.",
    },
  ],
};

export function getSamplePrompts(lang: Language) {
  return SAMPLE_SCAM_PROMPTS[lang] ?? SAMPLE_SCAM_PROMPTS.en;
}
