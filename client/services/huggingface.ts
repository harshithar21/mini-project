// services/huggingface.ts
// HuggingFace API service for emotion and sentiment analysis
// Uses advanced models: GoEmotions and Twitter RoBERTa sentiment
// Includes spell-checking and text normalization and 5-category mapping

const HF_API_TOKEN = import.meta.env.VITE_HF_API_TOKEN || "";

// Common spelling corrections for better understanding
const COMMON_MISSPELLINGS: Record<string, string> = {
  helo: "hello",
  hi: "hi",
  hey: "hey",
  gud: "good",
  ok: "okay",
  okk: "okay",
  thnx: "thanks",
  thanx: "thanks",
  thx: "thanks",
  ya: "yes",
  nope: "no",
  nah: "no",
  u: "you",
  ur: "your",
  wanna: "want to",
  gonna: "going to",
  gotta: "got to",
  kinda: "kind of",
  dunno: "don't know",
  dnt: "don't",
  dont: "don't",
  cant: "can't",
  wont: "won't",
  shouldnt: "shouldn't",
  im: "i'm",
  ive: "i've",
  shes: "she's",
  hes: "he's",
  theyre: "they're",
  thats: "that's",
  whats: "what's",
  whos: "who's",
  wheres: "where's",
  hows: "how's",
  lets: "let's",
};

// Normalize text for analysis
export function normalizeTextForAnalysis(text: string): string {
  let normalized = text.toLowerCase();

  Object.entries(COMMON_MISSPELLINGS).forEach(([misspelled, correct]) => {
    const regex = new RegExp(`\\b${misspelled}\\b`, "gi");
    normalized = normalized.replace(regex, correct);
  });

  // Remove extra whitespace
  normalized = normalized.replace(/\s+/g, " ").trim();

  return normalized;
}

export interface EmotionAnalysisResult {
  emotion: string; // one of: veryLow, low, neutral, positive, elated
  sentiment: string; // positive/negative/neutral
  severity: "normal" | "moderate" | "crisis";
  intent: string;
  confidence: number; // confidence from HF emotion model (0-1)
}

/**
 * 5 categories keywords (each ~25 words) used by fallback & mapping.
 * These lists are used to help detect the right category when HF is unavailable or to normalize HF labels.
 */
export const CATEGORY_KEYWORDS: Record<
  "veryLow" | "low" | "neutral" | "positive" | "elated",
  string[]
> = {
  veryLow: [
    "suicide",
    "kill myself",
    "die",
    "ending",
    "hopeless",
    "worthless",
    "empty",
    "numb",
    "horrible",
    "sobbing",
    "tearful",
    "miserable",
    "despair",
    "alone",
    "cut",
    "harm",
    "no reason",
    "give up",
    "breakdown",
    "overwhelmed",
    "cannot go on",
    "end it",
    "ruined",
    "destroyed",
    "unbearable",
  ],
  low: [
    "sad",
    "depressed",
    "down",
    "cry",
    "lonely",
    "hurt",
    "blue",
    "gloomy",
    "tragic",
    "mourn",
    "disappointed",
    "lost",
    "heartbroken",
    "grief",
    "broken",
    "sorrow",
    "heavy",
    "dreary",
    "lack energy",
    "tired",
    "empty",
    "low",
    "withdrawn",
    "disconnected",
    "melancholy",
  ],
  neutral: [
    "ok",
    "fine",
    "alright",
    "normal",
    "meh",
    "so-so",
    "average",
    "neutral",
    "indifferent",
    "unsure",
    "ambivalent",
    "not sure",
    "balanced",
    "steady",
    "calm",
    "okay",
    "nothing special",
    "as usual",
    "neutral feeling",
    "whatever",
    "no change",
    "same",
    "stable",
    "unchanged",
    "middling",
  ],
  positive: [
    "good",
    "happy",
    "content",
    "calm",
    "relieved",
    "satisfied",
    "grateful",
    "hopeful",
    "optimistic",
    "encouraged",
    "comfortable",
    "peaceful",
    "pleasant",
    "joyful",
    "smile",
    "cheerful",
    "relaxed",
    "bright",
    "uplifted",
    "secure",
    "energized",
    "motivated",
    "productive",
    "connected",
    "refreshed",
  ],
  elated: [
    "ecstatic",
    "elated",
    "excited",
    "thrilled",
    "overjoyed",
    "amazing",
    "bliss",
    "euphoric",
    "incredible",
    "celebrating",
    "best day",
    "on top",
    "can't stop smiling",
    "super happy",
    "amazed",
    "shining",
    "exhilarated",
    "jaw drop",
    "beyond happy",
    "radiant",
    "triumphant",
    "victorious",
    "exuberant",
    "sparkling",
    "life changing",
  ],
};

// HF label mapping to our standard emotions (coarse)
const EMOTION_LABELS = [
  "sadness",
  "joy",
  "anger",
  "fear",
  "disgust",
  "surprise",
  "love",
  "neutral",
  "anxiety",
  "loneliness",
  "stress",
  "confusion",
];

// Crisis and moderate keywords
const CRISIS_KEYWORDS = [
  "kill myself",
  "suicide",
  "die",
  "end my life",
  "worthless",
  "no reason to live",
  "cut myself",
  "jump off",
  "self harm",
  "hurt myself",
];

const MODERATE_KEYWORDS = [
  "depressed",
  "hopeless",
  "scared",
  "lonely",
  "anxious",
  "panic",
  "stress",
  "crying",
  "broken",
  "overwhelmed",
];

// Intent patterns (unchanged)
const INTENT_PATTERNS = {
  ask_advice: [
    "what should i do",
    "suggest",
    "help me solve",
    "how can i",
    "what can i do",
    "advice",
    "tips",
  ],
  venting: [
    "i hate my life",
    "everything sucks",
    "everything is terrible",
    "why me",
    "fed up",
    "sick of",
  ],
  seeking_support: [
    "please help",
    "i need someone",
    "i feel",
    "im struggling",
    "i'm struggling",
    "help me",
    "support",
    "i need help",
  ],
  general: ["tell me", "what", "how", "why"],
};

function determineSeverity(text: string): "normal" | "moderate" | "crisis" {
  const lower = text.toLowerCase();

  if (CRISIS_KEYWORDS.some((k) => lower.includes(k))) return "crisis";
  if (MODERATE_KEYWORDS.some((k) => lower.includes(k))) return "moderate";
  return "normal";
}

function detectIntent(text: string): string {
  const lower = text.toLowerCase();
  if (INTENT_PATTERNS.ask_advice.some((p) => lower.includes(p))) return "ask_advice";
  if (INTENT_PATTERNS.venting.some((p) => lower.includes(p))) return "venting";
  if (INTENT_PATTERNS.seeking_support.some((p) => lower.includes(p))) return "seeking_support";
  return "general_conversation";
}

// Map HF emotion label to one of our five coarse categories
function hfLabelToCategory(label: string): "veryLow" | "low" | "neutral" | "positive" | "elated" {
  const l = label.toLowerCase();
  if (["sadness", "sorrow", "grief", "remorse", "shame"].includes(l)) return "low";
  if (["anger", "disgust"].includes(l)) return "low";
  if (["fear", "anxiety", "stress"].includes(l)) return "veryLow";
  if (["loneliness"].includes(l)) return "low";
  if (["joy", "admiration", "amusement", "excitement", "relief"].includes(l)) return "positive";
  if (["love", "trust", "caring"].includes(l)) return "positive";
  if (["surprise"].includes(l)) return "positive";
  if (l === "neutral") return "neutral";
  return "neutral";
}

// Call HF emotion model
async function getEmotionFromHF(text: string): Promise<{ category: string; confidence: number }> {
  try {
    if (!HF_API_TOKEN) return { category: "neutral", confidence: 0 };

    const res = await fetch("https://api-inference.huggingface.co/models/joeddav/distilbert-base-uncased-go-emotions-student", {
      method: "POST",
      headers: { Authorization: `Bearer ${HF_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ inputs: text, options: { wait_for_model: true } }),
    });

    if (!res.ok) throw new Error(`HF emotion error ${res.status}`);

    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return { category: "neutral", confidence: 0 };

    const arr = data[0] as Array<{ label: string; score: number }>;
    arr.sort((a, b) => b.score - a.score);
    const top = arr[0];
    const cat = hfLabelToCategory(top.label);
    return { category: cat, confidence: top.score ?? 0 };
  } catch (err) {
    console.warn("HF emotion failed:", err);
    return { category: "neutral", confidence: 0 };
  }
}

// Call HF sentiment model
async function getSentimentFromHF(text: string): Promise<string> {
  try {
    if (!HF_API_TOKEN) return "neutral";
    const res = await fetch("https://api-inference.huggingface.co/models/cardiffnlp/twitter-roberta-base-sentiment-latest", {
      method: "POST",
      headers: { Authorization: `Bearer ${HF_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ inputs: text, options: { wait_for_model: true } }),
    });
    if (!res.ok) throw new Error("HF sentiment failed");
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return "neutral";
    const arr = data[0] as Array<{ label: string; score: number }>;
    arr.sort((a, b) => b.score - a.score);
    return arr[0].label.toLowerCase();
  } catch (err) {
    console.warn("HF sentiment failed:", err);
    return detectSentimentFallback(text);
  }
}

// Fallback emotion detection using category keyword lists (checks 5 categories)
function detectEmotionFallbackCategory(text: string): "veryLow" | "low" | "neutral" | "positive" | "elated" {
  const lower = text.toLowerCase();

  // exact phrase priority (crisis)
  if (CATEGORY_KEYWORDS.veryLow.some((k) => lower.includes(k))) return "veryLow";
  // low
  if (CATEGORY_KEYWORDS.low.some((k) => lower.includes(k))) return "low";
  // elated
  if (CATEGORY_KEYWORDS.elated.some((k) => lower.includes(k))) return "elated";
  // positive
  if (CATEGORY_KEYWORDS.positive.some((k) => lower.includes(k))) return "positive";
  // neutral
  if (CATEGORY_KEYWORDS.neutral.some((k) => lower.includes(k))) return "neutral";

  // default
  return "neutral";
}

function detectSentimentFallback(text: string): string {
  const lower = text.toLowerCase();
  const positiveWords = ["good","great","happy","love","wonderful","excellent","amazing","fantastic","blessed","grateful"];
  const negativeWords = ["bad","terrible","hate","awful","horrible","worst","sad","angry","frustrated","depressed"];
  const pos = positiveWords.filter(w => lower.includes(w)).length;
  const neg = negativeWords.filter(w => lower.includes(w)).length;
  if (pos > neg) return "positive";
  if (neg > pos) return "negative";
  return "neutral";
}

/** Public function: analyzeText */
export async function analyzeText(text: string): Promise<EmotionAnalysisResult> {
  try {
    const normalizedText = normalizeTextForAnalysis(text);
    const severity = determineSeverity(text);
    const intent = detectIntent(normalizedText);

    let category: "veryLow" | "low" | "neutral" | "positive" | "elated" = "neutral";
    let sentiment = "neutral";
    let confidence = 0;

    if (HF_API_TOKEN) {
      try {
        const [emotionRes, sentimentRes] = await Promise.all([
          getEmotionFromHF(normalizedText),
          getSentimentFromHF(normalizedText),
        ]);
        category = emotionRes.category as typeof category;
        confidence = emotionRes.confidence ?? 0;
        sentiment = sentimentRes;
      } catch (err) {
        // fallback
        category = detectEmotionFallbackCategory(normalizedText);
        sentiment = detectSentimentFallback(normalizedText);
        confidence = 0;
      }
    } else {
      // fallback-only
      category = detectEmotionFallbackCategory(normalizedText);
      sentiment = detectSentimentFallback(normalizedText);
      confidence = 0;
    }

    return {
      emotion: category,
      sentiment,
      severity,
      intent,
      confidence,
    };
  } catch (err) {
    console.error("analyzeText error:", err);
    return {
      emotion: detectEmotionFallbackCategory(text),
      sentiment: detectSentimentFallback(text),
      severity: determineSeverity(text),
      intent: detectIntent(text),
      confidence: 0,
    };
  }
}
