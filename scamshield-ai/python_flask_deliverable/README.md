# ScamShield AI — Python & Flask Full-Stack Deliverable

ScamShield AI is a full-stack fraud and phishing detection chatbot combining **Scikit-learn** (TF-IDF + Logistic Regression), **Tesseract OCR**, **Google Safe Browsing API**, **Gemini API**, and **SQLite** with English and Tamil support.

## Project Structure

```
python_flask_deliverable/
├── app.py                  # Flask server, auth, CSRF, user-isolated SQLite endpoints
├── database.py             # SQLite connection & schema initialization
├── ml_classifier.py        # Scikit-learn TF-IDF + LogisticRegression classifier
├── ocr_service.py          # Tesseract OCR (eng + tam) screenshot extractor
├── url_checker.py          # Google Safe Browsing API v4 + URL structural heuristics
├── gemini_service.py       # Gemini API bilingual fraud reasoning (EN / TA)
├── requirements.txt        # Pinned Python dependencies
├── .env.example            # Environment variable template
├── Dockerfile              # Production container with Tesseract + Gunicorn
├── render.yaml             # Render Blueprint deployment configuration
├── templates/index.html    # Responsive HTML chat UI
└── static/
    ├── style.css           # Light/Dark CSS variables & risk badges
    └── app.js              # Vanilla JS client with CSRF & XSS-safe DOM rendering
```

---

## 1. Install Tesseract OCR

### Windows
1. Download the official Windows installer from UB Mannheim (`tesseract-ocr-w64-setup-*.exe`).
2. During installation, expand **Additional language data** and select **Tamil (`tam`)**.
3. Add `C:\Program Files\Tesseract-OCR` to your system `PATH` environment variable.
4. Verify in PowerShell: `tesseract --version` and `tesseract --list-langs`.

### macOS
```bash
brew install tesseract tesseract-lang
tesseract --version
```

### Linux (Ubuntu / Debian)
```bash
sudo apt-get update
sudo apt-get install -y tesseract-ocr tesseract-ocr-eng tesseract-ocr-tam
tesseract --version
```

---

## 2. Configure Gemini & Google Safe Browsing APIs

1. **Gemini API Key**: Open Google AI Studio, create an API key, and store it as `GEMINI_API_KEY`.
2. **Google Safe Browsing API Key**:
   - Open Google Cloud Console → **APIs & Services → Library**.
   - Enable **Safe Browsing API**.
   - Go to **Credentials → Create Credentials → API Key** (restrict it to Safe Browsing API).
   - Store it as `GOOGLE_SAFE_BROWSING_API_KEY`.

---

## 3. Step-by-Step Local Setup

```bash
cd python_flask_deliverable
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Edit .env and fill GEMINI_API_KEY, GOOGLE_SAFE_BROWSING_API_KEY, and FLASK_SECRET_KEY

python ml_classifier.py   # Trains & saves data/fraud_model.joblib
python app.py             # Starts Flask at http://localhost:5000
```

---

## 4. Deployment Guidance

### Option A: Docker
```bash
docker build -t scamshield-ai .
docker run -d -p 5000:5000 \
  -e FLASK_SECRET_KEY="$(openssl rand -hex 32)" \
  -e GEMINI_API_KEY="your-key" \
  -e GOOGLE_SAFE_BROWSING_API_KEY="your-key" \
  -e FLASK_ENV="production" \
  -v scamshield_data:/app/data \
  scamshield-ai
```

### Option B: Render
1. Push `python_flask_deliverable/` to a GitHub repository.
2. In Render, choose **New → Blueprint** and select `render.yaml` (uses Docker runtime + persistent `/var/data` disk for SQLite and `fraud_model.joblib`).
3. Set `GEMINI_API_KEY` and `GOOGLE_SAFE_BROWSING_API_KEY` in the Render Environment tab (`FLASK_SECRET_KEY` is auto-generated).

---

## 5. Retraining & Extending the Scikit-learn Model

Prepare a UTF-8 CSV file (`dataset.csv`) with columns `text,label` (`1` = fraud, `0` = legitimate):

```python
from ml_classifier import retrain_from_csv
retrain_from_csv("dataset.csv", output_path="data/fraud_model.joblib")
```

To improve accuracy on regional Tamil/Tanglish scams, expand `TfidfVectorizer` with character n-grams (`analyzer="char_wb", ngram_range=(3, 5)`) or swap `LogisticRegression` for `CalibratedClassifierCV(LinearSVC())`.
