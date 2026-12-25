/**
 * Server-side Multinomial Naive Bayes + TF-IDF style fraud classifier.
 * Trained at boot on curated English & Tamil scam/legitimate examples to produce
 * an explainable ML risk score alongside Gemini reasoning.
 */

export interface MLClassificationResult {
  fraudProbability: number; // 0..100
  predictedClass: "fraud" | "legitimate";
  topSignals: Array<{ token: string; weight: number }>;
  modelName: string;
}

interface TrainingSample {
  text: string;
  label: 1 | 0; // 1 = fraud, 0 = legitimate
}

const TRAINING_DATA: TrainingSample[] = [
  // Fraud samples (English)
  { text: "urgent your bank account kyc expired click link verify pan card otp immediately suspended", label: 1 },
  { text: "congratulations you won lottery prize 25 lakh claim now pay processing fee tax charge", label: 1 },
  { text: "hr manager part time work from home earn 5000 daily liking youtube videos telegram task", label: 1 },
  { text: "your parcel seized by customs police drugs illegal press 1 skype digital arrest", label: 1 },
  { text: "upi cashback received enter upi pin approve collect request claim reward money", label: 1 },
  { text: "netflix account suspended update payment billing card details login http bit.ly", label: 1 },
  { text: "guaranteed 300 percent crypto profit investment vip signals group deposit usdt wallet", label: 1 },
  { text: "electricity bill overdue power disconnected tonight 9pm call helpline download anydesk teamviewer", label: 1 },
  { text: "apple id locked verify password security code immediately avoid permanent suspension", label: 1 },
  { text: "amazon lucky spin winner iphone 16 claim pay shipping fee 199 rupees", label: 1 },
  { text: "sbi yono blocked update aadhaar link within 24 hours click tinyurl", label: 1 },
  { text: "loan approved zero cibil instant disbursal pay registration insurance fee first", label: 1 },
  { text: "whatsapp verification code someone requested share 6 digit otp immediately", label: 1 },
  { text: "income tax refund approved submit bank debit card cvv expiry date", label: 1 },
  { text: "remote data entry job offer letter pay refundable laptop security deposit", label: 1 },
  { text: "microsoft virus detected call toll free support grant remote access anydesk", label: 1 },
  // Fraud samples (Tamil & Tanglish)
  { text: "உங்கள் வங்கி கணக்கு kyc முடக்கப்படும் உடனே லிங்கை கிளிக் செய்து otp அனுப்பவும்", label: 1 },
  { text: "பரிசு லாட்டரி வெற்றி 10 லட்சம் பதிவு கட்டணம் செலுத்தி பணத்தை பெறுங்கள்", label: 1 },
  { text: "வீட்டிலிருந்தே வேலை தினமும் 5000 சம்பாதிக்க டெலிகிராம் குழுவில் இணைந்து கட்டணம் செலுத்தவும்", label: 1 },
  { text: "கஸ்டம்ஸ் பார்சல் பறிமுதல் காவல்துறை நடவடிக்கை உடனே பணம் அனுப்பவும்", label: 1 },
  { text: "மின்சார கட்டணம் செலுத்தவில்லை இரவு மின் இணைப்பு துண்டிக்கப்படும் உடனே அழைக்கவும்", label: 1 },
  { text: "upi பணம் பெற பின் நம்பர் pin பதிவு செய்யவும்", label: 1 },
  // Legitimate samples (English)
  { text: "your otp for login is 482910 valid for 10 minutes do not share this code with anyone", label: 0 },
  { text: "account xx4821 debited for inr 350 at coffee shop available balance 12400", label: 0 },
  { text: "hi team reminder our weekly project sync meeting is tomorrow at 10am in conference room", label: 0 },
  { text: "your amazon order 402-1938 has been shipped and will arrive by friday", label: 0 },
  { text: "thank you for submitting your application our engineering recruiter will review your resume", label: 0 },
  { text: "monthly credit card statement for december is ready view inside official mobile banking app", label: 0 },
  { text: "flight confirmation indigo 6e-412 chennai to bengaluru departure 0830 hrs", label: 0 },
  { text: "github security alert new ssh key added to your personal repository settings", label: 0 },
  { text: "doctor appointment confirmed for monday 4pm at apollo clinic please arrive 10 mins early", label: 0 },
  { text: "electricity bill generated rs 1240 due date 25th pay via official tneb portal", label: 0 },
  { text: "dinner tonight at 730pm let me know if you want me to pick up groceries", label: 0 },
  { text: "quarterly financial report slides attached for review ahead of board call", label: 0 },
  // Legitimate samples (Tamil)
  { text: "நாளை காலை 10 மணிக்கு அலுவலக கூட்டம் நடைபெறும் அனைவரும் கலந்து கொள்ளவும்", label: 0 },
  { text: "உங்கள் ஆர்டர் அனுப்பப்பட்டது நாளை மாலை வீட்டிற்கு வந்து சேரும்", label: 0 },
  { text: "மருத்துவமனை நேரம் மாலை 4 மணிக்கு உறுதி செய்யப்பட்டுள்ளது", label: 0 },
  { text: "உங்கள் வங்கி கணக்கில் ரூ 500 வரவு வைக்கப்பட்டுள்ளது", label: 0 },
];

function tokenize(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/https?:\/\/[^\s]+/g, " url_token ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");
  const words = cleaned.split(/\s+/).filter((w) => w.length >= 2);
  const tokens: string[] = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

class MultinomialNaiveBayes {
  private vocab = new Set<string>();
  private fraudCounts = new Map<string, number>();
  private legitCounts = new Map<string, number>();
  private totalFraudTokens = 0;
  private totalLegitTokens = 0;
  private fraudDocs = 0;
  private legitDocs = 0;

  constructor(samples: TrainingSample[]) {
    for (const sample of samples) {
      const tokens = tokenize(sample.text);
      if (sample.label === 1) {
        this.fraudDocs++;
        for (const t of tokens) {
          this.vocab.add(t);
          this.fraudCounts.set(t, (this.fraudCounts.get(t) ?? 0) + 1);
          this.totalFraudTokens++;
        }
      } else {
        this.legitDocs++;
        for (const t of tokens) {
          this.vocab.add(t);
          this.legitCounts.set(t, (this.legitCounts.get(t) ?? 0) + 1);
          this.totalLegitTokens++;
        }
      }
    }
  }

  predict(text: string): MLClassificationResult {
    const tokens = tokenize(text);
    const vocabSize = Math.max(this.vocab.size, 1);
    const totalDocs = this.fraudDocs + this.legitDocs;
    let logProbFraud = Math.log(this.fraudDocs / totalDocs);
    let logProbLegit = Math.log(this.legitDocs / totalDocs);

    const tokenContributions = new Map<string, number>();

    for (const token of tokens) {
      const fCount = (this.fraudCounts.get(token) ?? 0) + 1; // Laplace smoothing
      const lCount = (this.legitCounts.get(token) ?? 0) + 1;
      const pF = Math.log(fCount / (this.totalFraudTokens + vocabSize));
      const pL = Math.log(lCount / (this.totalLegitTokens + vocabSize));
      logProbFraud += pF;
      logProbLegit += pL;

      const llr = pF - pL;
      if (this.vocab.has(token) && Math.abs(llr) > 0.25) {
        tokenContributions.set(token, (tokenContributions.get(token) ?? 0) + llr);
      }
    }

    // Also add structural high-risk pattern boosts (URLs, urgency + money/OTP)
    const lower = text.toLowerCase();
    let heuristicBoost = 0;
    if (/https?:\/\/|bit\.ly|tinyurl|t\.me\/|wa\.me\//i.test(lower)) heuristicBoost += 0.65;
    if (/\b(otp|pin|cvv|password|kyc|anydesk|teamviewer)\b/i.test(lower)) heuristicBoost += 0.85;
    if (/\b(urgent|immediately|24 hours|suspended|blocked|seized|arrest)\b/i.test(lower)) heuristicBoost += 0.7;
    if (/(உடனே|முடக்கப்படும்|கட்டணம்|லட்சம்|அவசரம்)/.test(lower)) heuristicBoost += 0.8;

    const diff = (logProbFraud - logProbLegit) * 0.45 + heuristicBoost;
    const prob = 1 / (1 + Math.exp(-diff));
    const fraudProbability = Math.round(Math.min(99, Math.max(1, prob * 100)));

    const topSignals = Array.from(tokenContributions.entries())
      .filter(([, w]) => w > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([token, weight]) => ({
        token: token.replace("_", " "),
        weight: Number(weight.toFixed(2)),
      }));

    return {
      fraudProbability,
      predictedClass: fraudProbability >= 55 ? "fraud" : "legitimate",
      topSignals,
      modelName: "MultinomialNB-TFIDF-v1",
    };
  }
}

const classifier = new MultinomialNaiveBayes(TRAINING_DATA);

export function classifyMessageML(text: string): MLClassificationResult {
  if (!text || !text.trim()) {
    return {
      fraudProbability: 15,
      predictedClass: "legitimate",
      topSignals: [],
      modelName: "MultinomialNB-TFIDF-v1",
    };
  }
  return classifier.predict(text);
}
