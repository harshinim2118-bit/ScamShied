import csv
import os
import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

MODEL_PATH = os.environ.get("MODEL_PATH", "data/fraud_model.joblib")

DEFAULT_SAMPLES = [
    ("Urgent! Your bank KYC is suspended. Click link and enter OTP now.", 1),
    ("Congratulations! You won 25 lakh lottery. Pay processing fee to claim.", 1),
    ("Part-time work from home earn 5000 daily on Telegram. Pay security deposit.", 1),
    ("FedEx parcel seized by Mumbai Customs. Join Skype call immediately or face arrest.", 1),
    ("Enter your UPI PIN to receive Rs 4999 Google Pay cashback reward.", 1),
    ("Electricity power disconnection tonight 9PM. Download AnyDesk and call officer.", 1),
    ("உங்கள் வங்கி கணக்கு KYC முடக்கப்படும் உடனே லிங்கை கிளிக் செய்து OTP அனுப்பவும்.", 1),
    ("வீட்டிலிருந்தே தினமும் ரூ.5000 சம்பாதிக்க டெலிகிராம் குழுவில் கட்டணம் செலுத்தவும்.", 1),
    ("Your login OTP is 482910. Valid for 10 minutes. Do not share with anyone.", 0),
    ("Account XX4821 debited Rs 450 via UPI. Available balance Rs 18420.", 0),
    ("Team weekly sync tomorrow at 10 AM in Conference Room B.", 0),
    ("Your Amazon order has shipped and will arrive by Friday.", 0),
    ("நாளை காலை 10 மணிக்கு அலுவலக கூட்டம் நடைபெறும்.", 0),
    ("உங்கள் ஆர்டர் அனுப்பப்பட்டது நாளை வீட்டிற்கு வரும்.", 0),
]


def train_and_save_model(samples=None, output_path: str = MODEL_PATH) -> Pipeline:
    data = samples or DEFAULT_SAMPLES
    texts = [row[0] for row in data]
    labels = [int(row[1]) for row in data]

    pipeline = Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    max_features=8000,
                    sublinear_tf=True,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    max_iter=1000,
                    class_weight="balanced",
                    C=1.5,
                ),
            ),
        ]
    )
    pipeline.fit(texts, labels)

    model_dir = os.path.dirname(output_path)
    if model_dir:
        os.makedirs(model_dir, exist_ok=True)
    joblib.dump(pipeline, output_path)
    return pipeline


def retrain_from_csv(csv_path: str, output_path: str = MODEL_PATH) -> Pipeline:
    rows = []
    with open(csv_path, "r", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for item in reader:
            text = (item.get("text") or "").strip()
            label = item.get("label")
            if text and label in ("0", "1"):
                rows.append((text, int(label)))
    if len(rows) < 4:
        raise ValueError("CSV must contain at least 4 valid rows with text and label (0/1).")
    return train_and_save_model(rows, output_path)


def load_model() -> Pipeline:
    if os.path.exists(MODEL_PATH):
        return joblib.load(MODEL_PATH)
    return train_and_save_model()


_MODEL = None


def predict_fraud_score(text: str) -> dict:
    global _MODEL
    if _MODEL is None:
        _MODEL = load_model()
    if not text or not text.strip():
        return {"fraud_probability": 15, "predicted_class": "legitimate", "top_signals": []}

    probs = _MODEL.predict_proba([text])[0]
    fraud_prob = int(round(float(probs[1]) * 100))

    vec = _MODEL.named_steps["tfidf"]
    clf = _MODEL.named_steps["clf"]
    features = vec.get_feature_names_out()
    coefs = clf.coef_[0]
    transformed = vec.transform([text]).toarray()[0]

    contributions = []
    for idx, val in enumerate(transformed):
        if val > 0 and coefs[idx] > 0:
            contributions.append((features[idx], round(float(val * coefs[idx]), 3)))
    contributions.sort(key=lambda x: x[1], reverse=True)

    return {
        "fraud_probability": fraud_prob,
        "predicted_class": "fraud" if fraud_prob >= 55 else "legitimate",
        "top_signals": [item[0] for item in contributions[:5]],
    }


if __name__ == "__main__":
    train_and_save_model()
    print(f"Trained Scikit-learn fraud model saved to {MODEL_PATH}")
