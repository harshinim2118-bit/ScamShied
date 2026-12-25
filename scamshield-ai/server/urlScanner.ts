export interface UrlInspectionResult {
  url: string;
  hostname: string;
  safeBrowsingStatus: "flagged" | "clean" | "unchecked";
  threatTypes: string[];
  structuralWarnings: string[];
  riskVerdict: "High" | "Medium" | "Low";
}

const SUSPICIOUS_TLDS = new Set([
  "xyz",
  "top",
  "click",
  "loan",
  "tk",
  "ml",
  "ga",
  "cf",
  "gq",
  "work",
  "zip",
  "mov",
  "buzz",
  "icu",
  "monster",
  "rest",
]);

const URL_SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "rb.gy",
  "cutt.ly",
  "shorturl.at",
  "rebrand.ly",
]);

const BRAND_KEYWORDS = [
  "paypal",
  "amazon",
  "apple",
  "microsoft",
  "google",
  "whatsapp",
  "netflix",
  "sbi",
  "hdfc",
  "icici",
  "axis",
  "paytm",
  "phonepe",
  "gpay",
  "fedex",
  "dhl",
  "indiapost",
  "epfo",
  "incometax",
];

const OFFICIAL_DOMAINS = new Set([
  "paypal.com",
  "amazon.com",
  "amazon.in",
  "apple.com",
  "microsoft.com",
  "google.com",
  "whatsapp.com",
  "netflix.com",
  "onlinesbi.sbi",
  "sbi.co.in",
  "hdfcbank.com",
  "icicibank.com",
  "axisbank.com",
  "paytm.com",
  "phonepe.com",
  "fedex.com",
  "dhl.com",
  "indiapost.gov.in",
  "epfindia.gov.in",
  "incometax.gov.in",
]);

export function extractUrls(text: string): string[] {
  if (!text) return [];
  const normalized = text.replace(/hxxps?:\/\//gi, (m) =>
    m.toLowerCase().startsWith("hxxps") ? "https://" : "http://"
  );

  const matches = new Set<string>();
  const urlRegex = /\b(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/gi;
  for (const m of normalized.match(urlRegex) ?? []) {
    const cleaned = m.replace(/[),.;!?]+$/, "");
    matches.add(cleaned.startsWith("http") ? cleaned : `https://${cleaned}`);
  }

  // Also detect dangerous inline schemes
  const schemeRegex = /\b(?:javascript|data|vbscript):[^\s]+/gi;
  for (const m of text.match(schemeRegex) ?? []) {
    matches.add(m);
  }

  return Array.from(matches).slice(0, 10);
}

function inspectUrlStructurally(rawUrl: string): {
  hostname: string;
  warnings: string[];
  score: number;
} {
  const warnings: string[] = [];
  let score = 0;

  if (/^(javascript|data|vbscript):/i.test(rawUrl)) {
    return {
      hostname: "inline-script",
      warnings: ["Dangerous executable URI scheme detected"],
      score: 100,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      hostname: rawUrl.slice(0, 64),
      warnings: ["Malformed URL structure"],
      score: 50,
    };
  }

  const host = parsed.hostname.toLowerCase();

  if (parsed.username || parsed.password || rawUrl.includes("@")) {
    warnings.push("Contains '@' credential/redirect obfuscation");
    score += 45;
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) {
    warnings.push("Uses raw IP address instead of a verified domain name");
    score += 50;
  }

  if (host.includes("xn--")) {
    warnings.push("Uses Punycode (IDN) characters that may spoof lookalike letters");
    score += 40;
  }

  const labels = host.split(".");
  const tld = labels[labels.length - 1] || "";
  if (SUSPICIOUS_TLDS.has(tld)) {
    warnings.push(`High-abuse top-level domain (.${tld})`);
    score += 30;
  }

  if (labels.length >= 4) {
    warnings.push("Excessive subdomain nesting often used in phishing links");
    score += 20;
  }

  if (URL_SHORTENERS.has(host)) {
    warnings.push("Shortened URL obscures the final destination domain");
    score += 25;
  }

  if (parsed.protocol === "http:") {
    warnings.push("Unencrypted HTTP connection (no TLS/HTTPS)");
    score += 15;
  }

  // Brand impersonation check
  const rootDomain = labels.slice(-2).join(".");
  for (const brand of BRAND_KEYWORDS) {
    if (host.includes(brand) && !OFFICIAL_DOMAINS.has(rootDomain) && !OFFICIAL_DOMAINS.has(host)) {
      warnings.push(`Possible impersonation of '${brand}' on non-official domain (${host})`);
      score += 45;
      break;
    }
  }

  // Hyphen / digit-substitution check
  if ((host.match(/-/g)?.length ?? 0) >= 2) {
    warnings.push("Multiple hyphens in domain name (common phishing pattern)");
    score += 20;
  }

  return { hostname: host, warnings, score };
}

export async function verifyUrls(text: string): Promise<{
  urls: UrlInspectionResult[];
  safeBrowsingConfigured: boolean;
}> {
  const extracted = extractUrls(text);
  const apiKey = process.env.GOOGLE_SAFE_BROWSING_API_KEY?.trim();
  const safeBrowsingConfigured = Boolean(apiKey);

  if (extracted.length === 0) {
    return { urls: [], safeBrowsingConfigured };
  }

  const threatMap = new Map<string, string[]>();

  if (apiKey) {
    const httpUrls = extracted.filter((u) => /^https?:\/\//i.test(u));
    if (httpUrls.length > 0) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const resp = await fetch(
          `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              client: { clientId: "scamshield-ai", clientVersion: "1.0.0" },
              threatInfo: {
                threatTypes: [
                  "MALWARE",
                  "SOCIAL_ENGINEERING",
                  "UNWANTED_SOFTWARE",
                  "POTENTIALLY_HARMFUL_APPLICATION",
                ],
                platformTypes: ["ANY_PLATFORM"],
                threatEntryTypes: ["URL"],
                threatEntries: httpUrls.map((url) => ({ url })),
              },
            }),
          }
        );
        clearTimeout(timer);
        if (resp.ok) {
          const data = (await resp.json()) as {
            matches?: Array<{ threat?: { url?: string }; threatType?: string }>;
          };
          for (const match of data.matches ?? []) {
            const matchedUrl = match.threat?.url;
            if (matchedUrl && match.threatType) {
              const arr = threatMap.get(matchedUrl) ?? [];
              arr.push(match.threatType);
              threatMap.set(matchedUrl, arr);
            }
          }
        }
      } catch {
        // Gracefully degrade to structural URL inspection if Safe Browsing network call fails
      }
    }
  }

  const results: UrlInspectionResult[] = extracted.map((url) => {
    const structural = inspectUrlStructurally(url);
    const threats = threatMap.get(url) ?? [];
    const status: UrlInspectionResult["safeBrowsingStatus"] = !apiKey
      ? "unchecked"
      : threats.length > 0
      ? "flagged"
      : "clean";

    let riskVerdict: "High" | "Medium" | "Low" = "Low";
    if (threats.length > 0 || structural.score >= 50) {
      riskVerdict = "High";
    } else if (structural.score >= 20 || structural.warnings.length > 0) {
      riskVerdict = "Medium";
    }

    return {
      url,
      hostname: structural.hostname,
      safeBrowsingStatus: status,
      threatTypes: threats,
      structuralWarnings: structural.warnings,
      riskVerdict,
    };
  });

  return { urls: results, safeBrowsingConfigured };
}
