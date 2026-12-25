import json
import os
from google import genai
from google.genai import types

_client = None


def get_client() -> genai.Client:
    global _client
    if _client is None:
        api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY environment variable is not configured.")
        _client = genai.Client(api_key=api_key)
    return _client


def analyze_with_gemini(
    user_text: str,
    ocr_text: str,
    ml_result: dict,
    url_report: dict,
    language: str = "en",
) -> dict:
    client = get_client()
    lang_note = (
        "Write fraud_category, summary, explanation, red_flags, and recommendations in Tamil (தமிழ்)."
        if language == "ta"
        else "Write fraud_category, summary, explanation, red_flags, and recommendations in plain English."
    )

    prompt = f"""
You are ScamShield AI, a cybersecurity fraud detection expert.
Analyze this submission and combine the ML classifier and URL inspection evidence.
{lang_note}
Keep risk_level strictly as "Low", "Medium", or "High".

Submitted message:
{user_text or "(None)"}

OCR extracted text:
{ocr_text or "(None)"}

Scikit-learn classifier output:
{json.dumps(ml_result)}

URL verification output:
{json.dumps(url_report)}

Return JSON with keys:
risk_level, confidence, fraud_category, summary, explanation, red_flags (list), recommendations (list).
""".strip()

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
        ),
    )
    return json.loads(response.text)
