import json
import os
import secrets
from functools import wraps
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request, session
from flask_wtf.csrf import CSRFProtect, generate_csrf
from werkzeug.security import check_password_hash, generate_password_hash

from database import get_db, init_db, utc_now_iso
from gemini_service import analyze_with_gemini
from ml_classifier import predict_fraud_score
from ocr_service import extract_text_from_image
from url_checker import check_urls

load_dotenv()

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32)
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = os.environ.get("FLASK_ENV") == "production"
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024

csrf = CSRFProtect(app)
init_db()


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Authentication required."}), 401
        return fn(*args, **kwargs)

    return wrapper


@app.route("/")
def index():
    return render_template("index.html", csrf_token=generate_csrf())


@app.route("/api/csrf-token", methods=["GET"])
def get_csrf():
    return jsonify({"csrf_token": generate_csrf()})


@app.route("/api/me", methods=["GET"])
def me():
    uid = session.get("user_id")
    if not uid:
        return jsonify({"user": None})
    with get_db() as conn:
        row = conn.execute("SELECT id, email, name FROM users WHERE id = ?", (uid,)).fetchone()
    if not row:
        session.clear()
        return jsonify({"user": None})
    return jsonify({"user": dict(row)})


@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    name = (data.get("name") or "").strip()
    password = data.get("password") or ""

    if not email or "@" not in email or not name or len(password) < 8:
        return jsonify({"error": "Valid email, name, and 8+ character password are required."}), 400

    pw_hash = generate_password_hash(password, method="scrypt")
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            return jsonify({"error": "An account with this email already exists."}), 409
        cur = conn.execute(
            "INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (email, name, pw_hash, utc_now_iso()),
        )
        uid = cur.lastrowid

    session["user_id"] = uid
    return jsonify({"user": {"id": uid, "email": email, "name": name}}), 201


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    with get_db() as conn:
        row = conn.execute(
            "SELECT id, email, name, password_hash FROM users WHERE email = ?", (email,)
        ).fetchone()

    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    session["user_id"] = row["id"]
    return jsonify({"user": {"id": row["id"], "email": row["email"], "name": row["name"]}})


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/conversations", methods=["GET"])
@login_required
def list_conversations():
    uid = session["user_id"]
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, title, last_risk, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC",
            (uid,),
        ).fetchall()
    return jsonify({"conversations": [dict(r) for r in rows]})


@app.route("/api/conversations/<int:conv_id>/messages", methods=["GET"])
@login_required
def get_messages(conv_id: int):
    uid = session["user_id"]
    with get_db() as conn:
        conv = conn.execute(
            "SELECT id FROM conversations WHERE id = ? AND user_id = ?", (conv_id, uid)
        ).fetchone()
        if not conv:
            return jsonify({"error": "Conversation not found."}), 404
        rows = conn.execute(
            "SELECT id, role, content, ocr_text, analysis_json, created_at FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY id ASC",
            (conv_id, uid),
        ).fetchall()
    return jsonify(
        {
            "messages": [
                {
                    "id": r["id"],
                    "role": r["role"],
                    "content": r["content"],
                    "ocr_text": r["ocr_text"],
                    "analysis": json.loads(r["analysis_json"]) if r["analysis_json"] else None,
                    "created_at": r["created_at"],
                }
                for r in rows
            ]
        }
    )


@app.route("/api/conversations/<int:conv_id>", methods=["DELETE"])
@login_required
def delete_conversation(conv_id: int):
    uid = session["user_id"]
    with get_db() as conn:
        cur = conn.execute(
            "DELETE FROM conversations WHERE id = ? AND user_id = ?", (conv_id, uid)
        )
        if cur.rowcount == 0:
            return jsonify({"error": "Conversation not found."}), 404
    return jsonify({"ok": True})


@app.route("/api/analyze", methods=["POST"])
@login_required
def analyze():
    uid = session["user_id"]
    user_text = (request.form.get("text") or "").strip()
    language = request.form.get("language") if request.form.get("language") in ("en", "ta") else "en"
    conv_id = request.form.get("conversation_id", type=int)

    ocr_text = ""
    if "image" in request.files and request.files["image"].filename:
        image_bytes = request.files["image"].read()
        ocr_text = extract_text_from_image(image_bytes)

    combined_text = "\n".join(part for part in [user_text, ocr_text] if part).strip()
    if not combined_text:
        return jsonify({"error": "Provide a suspicious message, URL, or readable screenshot."}), 400

    ml_result = predict_fraud_score(combined_text)
    url_report = check_urls(combined_text)
    gemini_result = analyze_with_gemini(user_text, ocr_text, ml_result, url_report, language)

    full_analysis = {
        **gemini_result,
        "ml_score": ml_result["fraud_probability"],
        "ml_signals": ml_result["top_signals"],
        "urls": url_report["urls"],
    }

    now = utc_now_iso()
    with get_db() as conn:
        if conv_id:
            conv = conn.execute(
                "SELECT id FROM conversations WHERE id = ? AND user_id = ?", (conv_id, uid)
            ).fetchone()
            if not conv:
                return jsonify({"error": "Conversation not found."}), 404
        else:
            title = (user_text or ocr_text)[:52]
            cur = conn.execute(
                "INSERT INTO conversations (user_id, title, last_risk, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (uid, title, full_analysis["risk_level"], now, now),
            )
            conv_id = cur.lastrowid

        conn.execute(
            "INSERT INTO messages (conversation_id, user_id, role, content, ocr_text, created_at) VALUES (?, ?, 'user', ?, ?, ?)",
            (conv_id, uid, user_text or "[Screenshot uploaded]", ocr_text or None, now),
        )
        conn.execute(
            "INSERT INTO messages (conversation_id, user_id, role, content, analysis_json, created_at) VALUES (?, ?, 'assistant', ?, ?, ?)",
            (conv_id, uid, full_analysis["summary"], json.dumps(full_analysis), now),
        )
        conn.execute(
            "UPDATE conversations SET last_risk = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (full_analysis["risk_level"], now, conv_id, uid),
        )

    return jsonify({"conversation_id": conv_id, "ocr_text": ocr_text, "analysis": full_analysis})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False)
