import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const dataDir = path.resolve(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "scamshield.db");
export const db = new DatabaseSync(dbPath);

db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    preferred_lang TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    last_risk TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    input_type TEXT NOT NULL DEFAULT 'text',
    ocr_text TEXT,
    analysis_json TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS scam_corpus (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    title TEXT NOT NULL,
    sample_text TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en',
    embedding_json TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at ASC);
`);

export interface ScamCorpusPattern {
  id: string;
  category: string;
  risk_level: "Low" | "Medium" | "High";
  title: string;
  sample_text: string;
  language: "en" | "ta";
  embedding_json: string | null;
}

const SEED_PATTERNS: Array<Omit<ScamCorpusPattern, "embedding_json">> = [
  {
    id: "pat-bank-kyc",
    category: "Banking & KYC Phishing",
    risk_level: "High",
    title: "Urgent Bank Account / KYC Suspension",
    sample_text:
      "Dear customer, your bank account and PAN KYC will be blocked within 24 hours. Click http://sbi-kyc-update.xyz/verify immediately and enter your OTP and netbanking password.",
    language: "en",
  },
  {
    id: "pat-upi-refund",
    category: "UPI & Payment Request Fraud",
    risk_level: "High",
    title: "Fake UPI Cashback / QR Scan Trap",
    sample_text:
      "Congratulations! You received Rs. 4,999 cashback on Google Pay. Enter your UPI PIN after clicking this collect request link to claim money into your bank.",
    language: "en",
  },
  {
    id: "pat-job-task",
    category: "Fake Job & Task Scam",
    risk_level: "High",
    title: "WhatsApp Part-Time Work & Prepaid Task Fraud",
    sample_text:
      "HR Manager from Amazon Recruiting: Earn Rs 5000-8000 daily liking YouTube videos from home. Join our Telegram mentor and pay Rs 1000 security deposit to unlock VIP tasks.",
    language: "en",
  },
  {
    id: "pat-parcel-customs",
    category: "Courier & Digital Arrest Impersonation",
    risk_level: "High",
    title: "FedEx / Customs Seized Parcel Threat",
    sample_text:
      "Your FedEx parcel containing illegal documents has been seized by Mumbai Customs. Press 1 or join Skype video verification with Cyber Crime Police immediately to avoid arrest.",
    language: "en",
  },
  {
    id: "pat-lottery-prize",
    category: "Lottery & Advance-Fee Scam",
    risk_level: "High",
    title: "Unclaimed Lottery / Car Winner Fee",
    sample_text:
      "You have won 25 Lakh Rupees in KBC Lucky Draw! Contact WhatsApp officer and transfer Rs 8,500 processing GST charge before 5 PM today.",
    language: "en",
  },
  {
    id: "pat-crypto-double",
    category: "Investment & Crypto Scam",
    risk_level: "High",
    title: "Guaranteed High-Return Trading Group",
    sample_text:
      "Join our VIP institutional crypto signals channel! Guaranteed 300% profit in 48 hours with zero risk. Deposit USDT to our private wallet to activate auto-trading.",
    language: "en",
  },
  {
    id: "pat-tamil-kyc",
    category: "வங்கி & KYC மோசடி (Banking Phishing)",
    risk_level: "High",
    title: "அவசர வங்கி கணக்கு KYC முடக்கம் எச்சரிக்கை",
    sample_text:
      "உங்கள் வங்கி கணக்கு மற்றும் ஆதார் KYC இன்று இரவு 9 மணிக்குள் முடக்கப்படும். உடனே கீழே உள்ள லிங்கை கிளிக் செய்து உங்கள் OTP மற்றும் பின் எண்ணை பதிவு செய்யவும்.",
    language: "ta",
  },
  {
    id: "pat-tamil-job",
    category: "போலி வேலைவாய்ப்பு மோசடி (Fake Job Scam)",
    risk_level: "High",
    title: "வீட்டிலிருந்தே தினமும் ரூ.5000 சம்பாதிக்கலாம்",
    sample_text:
      "வீட்டிலிருந்தே பகுதி நேர வேலை! தினமும் 2 மணி நேரம் வேலை செய்து ரூ.5000 சம்பாதிக்கலாம். பதிவு கட்டணமாக ரூ.500 செலுத்தி டெலிகிராம் குழுவில் இணையவும்.",
    language: "ta",
  },
  {
    id: "pat-legit-otp",
    category: "Legitimate Transactional Alert",
    risk_level: "Low",
    title: "Standard Informational Bank Debit SMS",
    sample_text:
      "Your A/c XX4821 is debited for INR 450.00 on 19-Dec-26 via UPI. Available balance: INR 18,420.50. If not done by you, call official bank helpline 1800-425-3800.",
    language: "en",
  },
];

const existingCount = db
  .prepare("SELECT COUNT(*) as count FROM scam_corpus")
  .get() as { count: number };

if (existingCount.count === 0) {
  const insertStmt = db.prepare(`
    INSERT INTO scam_corpus (id, category, risk_level, title, sample_text, language, embedding_json)
    VALUES (?, ?, ?, ?, ?, ?, NULL)
  `);
  for (const p of SEED_PATTERNS) {
    insertStmt.run(p.id, p.category, p.risk_level, p.title, p.sample_text, p.language);
  }
}

export function generateId(prefix = ""): string {
  const raw = crypto.randomUUID();
  return prefix ? `${prefix}_${raw}` : raw;
}
