import os
import re
from urllib.parse import urlparse
import requests

SAFE_BROWSING_KEY = os.environ.get("GOOGLE_SAFE_BROWSING_API_KEY", "").strip()
SUSPICIOUS_TLDS = {"xyz", "top", "click", "loan", "tk", "ml", "ga", "cf", "gq", "work"}
SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "rb.gy", "cutt.ly", "goo.gl"}


def extract_urls(text: str) -> list[str]:
    if not text:
        return []
    normalized = re.sub(r"hxxps?://", lambda m: "https://" if "s" in m.group(0).lower() else "http://", text, flags=re.I)
    raw = re.findall(r"(?:https?://|www\.)[^\s<>\"']+", normalized, flags=re.I)
    cleaned = []
    for url in raw[:10]:
        u = url.rstrip(".,);!?")
        cleaned.append(u if u.startswith("http") else f"https://{u}")
    return list(dict.fromkeys(cleaned))


def check_urls(text: str) -> dict:
    urls = extract_urls(text)
    if not urls:
        return {"safe_browsing_configured": bool(SAFE_BROWSING_KEY), "urls": []}

    flagged_map = {}
    if SAFE_BROWSING_KEY:
        try:
            resp = requests.post(
                f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={SAFE_BROWSING_KEY}",
                json={
                    "client": {"clientId": "scamshield-ai", "clientVersion": "1.0.0"},
                    "threatInfo": {
                        "threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
                        "platformTypes": ["ANY_PLATFORM"],
                        "threatEntryTypes": ["URL"],
                        "threatEntries": [{"url": u} for u in urls],
                    },
                },
                timeout=5,
            )
            if resp.ok:
                for match in resp.json().get("matches", []):
                    u = match.get("threat", {}).get("url")
                    t = match.get("threatType")
                    if u and t:
                        flagged_map.setdefault(u, []).append(t)
        except requests.RequestException:
            pass

    results = []
    for url in urls:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        warnings = []
        if "@" in url:
            warnings.append("Credential '@' obfuscation in URL")
        if "xn--" in host:
            warnings.append("Punycode lookalike domain")
        if host.split(".")[-1] in SUSPICIOUS_TLDS:
            warnings.append("High-abuse top-level domain")
        if host in SHORTENERS:
            warnings.append("URL shortener hides final destination")
        if parsed.scheme == "http":
            warnings.append("Unencrypted HTTP connection")

        threats = flagged_map.get(url, [])
        risk = "High" if threats else ("Medium" if warnings else "Low")
        results.append(
            {
                "url": url,
                "hostname": host,
                "safe_browsing_status": "flagged" if threats else ("clean" if SAFE_BROWSING_KEY else "unchecked"),
                "threat_types": threats,
                "warnings": warnings,
                "risk": risk,
            }
        )

    return {"safe_browsing_configured": bool(SAFE_BROWSING_KEY), "urls": results}
