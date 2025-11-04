// chat.tsx
import { useState, useRef, useEffect } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Send,
  Lightbulb,
  Heart,
  Copy,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  Sparkles,
  Brain,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { analyzeText } from "@/services/huggingface";
import { detectCrisis } from "@/services/crisisEngine";
import {
  getSupportiveResponse,
  getWellnessSuggestion,
} from "@/services/supportiveResponses";
import { useAppContext } from "@/contexts/AppContext";

interface Message {
  id: string;
  text: string;
  sender: "user" | "ai";
  timestamp: Date;
  emotion?: string; // normalized category label like "very low", "low", "neutral", "positive", "elated"
  sentiment?: string; // "positive" | "negative" | "neutral"
  severity?: string;
  intent?: string;
  isCrisis?: boolean;
  isTyping?: boolean;
  numericMood?: number; // 0..10 numeric mood derived from emotion
}

const suggestedPrompts = [
  "I'm feeling anxious about work",
  "I've had a great day!",
  "Help me manage my stress",
  "I need grounding techniques",
  "What can improve my mood?",
  "I'm struggling with loneliness",
];

const quickActions = [
  { icon: "😌", label: "Meditation Tips", query: "Can you give me meditation tips?" },
  { icon: "🎯", label: "Goal Setting", query: "Help me set realistic wellness goals" },
  { icon: "🌙", label: "Sleep Help", query: "I'm having trouble sleeping" },
  { icon: "💪", label: "Motivation", query: "I need motivation and encouragement" },
];

/**
 * 5 categories exactly as requested:
 * 1 - Very Low 😭
 * 2 - Low 😢
 * 3 - Neutral 😐
 * 4 - Positive 🙂
 * 5 - Elated 🥰
 *
 * Each category has ~25 example keywords (kept in dashboard logic too) — used here for fallback mapping & explanation.
 */
const moodCategories = [
  {
    id: 1,
    key: "veryLow",
    emoji: "😭",
    label: "Very Low",
    keywords: [
      "suicidal","hopeless","worthless","cutting","empty","numb","devastated","unbearable","broken",
      "miserable","crying","despair","alone","helpless","drowning","overwhelmed","suicide","end it",
      "no hope","give up","can't go on","destroyed","ruined","hating life","die"
    ],
  },
  {
    id: 2,
    key: "low",
    emoji: "😢",
    label: "Low",
    keywords: [
      "sad","down","depressed","blue","lonely","hurt","tears","bad day","lost","upset","grief","broken",
      "disappointed","cry","ache","sorrow","empty","missing","nostalgic","heavy","drained","tired",
      "low energy","withdrawn","melancholy"
    ],
  },
  {
    id: 3,
    key: "neutral",
    emoji: "😐",
    label: "Neutral",
    keywords: [
      "okay","fine","meh","neutral","so-so","alright","nothing","normal","indifferent","average",
      "bored","steady","calm-ish","balanced","routine","busy","ok","soso","middling","typical",
      "fine i guess","not bad","not great","so so","neutrality"
    ],
  },
  {
    id: 4,
    key: "positive",
    emoji: "🙂",
    label: "Positive",
    keywords: [
      "good","content","calm","relieved","hopeful","better","grateful","satisfied","nice","pleasant",
      "optimistic","motivated","productive","energized","encouraged","relaxed","smile","comfortable",
      "coping","positive","stable","settled","peaceful","okay good","doing well"
    ],
  },
  {
    id: 5,
    key: "elated",
    emoji: "🥰",
    label: "Elated",
    keywords: [
      "happy","ecstatic","joyful","excited","elated","thrilled","amazing","fantastic","blessed",
      "celebrating","in love","overjoyed","cheerful","energetic","sparkling","confident","accomplished",
      "proud","euphoric","joy","radiant","smiling","stoked","on top","amazed"
    ],
  },
];

/** Map HuggingFace / fallback emotions -> numeric mood 0..10 (kept sensible to influence category) */
function mapEmotionToNumeric(emotionLabel?: string): number {
  if (!emotionLabel) return 5; // neutral default
  const e = emotionLabel.toLowerCase();

  // Direct heuristic mapping (can be tuned)
  if (["joy", "happy", "elation", "amusement", "excitement"].some(x => e.includes(x))) return 9;
  if (["love", "admiration", "gratitude", "pride"].some(x => e.includes(x))) return 9;
  if (["surprise", "relief"].some(x => e.includes(x))) return 7;
  if (["neutral", "calm", "content"].some(x => e.includes(x))) return 5;
  if (["sadness", "sorrow", "grief", "remorse", "disappointment"].some(x => e.includes(x))) return 2;
  if (["anger", "annoyance", "disgust"].some(x => e.includes(x))) return 3;
  if (["fear", "anxiety", "nervous", "panic", "stress"].some(x => e.includes(x))) return 3;
  if (["loneliness", "isolated"].some(x => e.includes(x))) return 2;
  if (["confusion", "unclear", "puzzled", "lost"].some(x => e.includes(x))) return 4;

  // fallback neutral
  return 5;
}

/** Convert numeric 0..10 -> category object (1..5) */
function numericToCategory(num: number) {
  const n = Math.max(0, Math.min(10, num));
  if (n <= 2) return moodCategories[0];
  if (n <= 4) return moodCategories[1];
  if (n <= 6) return moodCategories[2];
  if (n <= 8) return moodCategories[3];
  return moodCategories[4];
}

/** Keyword fallback detection (if analyzeText fails) -> returns category object + numeric */
function detectCategoryFromTextFallback(text: string) {
  const lower = (text || "").toLowerCase();
  // check each category keywords and count matches to choose best
  const scores = moodCategories.map((c) => {
    let count = 0;
    for (const kw of c.keywords) {
      if (lower.includes(kw)) count += 1;
    }
    return { cat: c, count };
  });
  scores.sort((a, b) => b.count - a.count);
  if (scores[0].count === 0) {
    // no strong keyword -> neutral
    return { numeric: 5, category: moodCategories[2] };
  }
  // numeric estimate: map category id to representative numeric
  const rep = [1, 2.5, 5, 7.5, 9];
  const numeric = rep[scores[0].cat.id - 1] ?? 5;
  return { numeric, category: scores[0].cat };
}

export default function Chat() {
  const { addChatMessage } = useAppContext();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      text: "Hello! 💙 I'm MindCare, your personal AI wellness companion. I'm here to listen, understand, and support you through anything you're feeling. Whether you're celebrating a win, working through a challenge, or just need someone to talk to—I'm here for you.\n\nShare what's on your mind, and I'll provide thoughtful, personalized support tailored to what you're experiencing. You're not alone in this journey.",
      sender: "ai",
      timestamp: new Date(),
      emotion: "positive",
      numericMood: 8,
    },
  ]);

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [crisisActive, setCrisisActive] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, "up" | "down">>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // new helper to send arbitrary user text (used for suggested prompts / quick actions)
  const sendUserText = async (text: string) => {
    if (!text.trim() || isLoading || crisisActive) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      text,
      sender: "user",
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    // typing indicator
    const typingId = `typing-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: typingId, text: "", sender: "ai", timestamp: new Date(), isTyping: true },
    ]);

    try {
      const analysis = await analyzeText(text); // huggingface service
      const crisisCheck = detectCrisis(text);

      // small delay so typing indicator shows briefly
      await new Promise((res) => setTimeout(res, 600));

      // remove typing indicator
      setMessages((prev) => prev.filter((m) => m.id !== typingId));

      if (crisisCheck.isCrisis) {
        setCrisisActive(true);
        const crisisMessage: Message = {
          id: (Date.now() + 1).toString(),
          text: crisisCheck.emergencyResponse,
          sender: "ai",
          timestamp: new Date(),
          severity: "crisis",
          isCrisis: true,
        };
        setMessages((prev) => [...prev, crisisMessage]);
        setIsLoading(false);
        return;
      }

      // get supportive reply (existing helper)
      const supportiveResponse = getSupportiveResponse({
        emotion: analysis.emotion,
        sentiment: analysis.sentiment,
        intent: analysis.intent,
        isCrisis: false,
      });

      // decide numericMood and category:
      // prefer HF emotion -> numeric -> category, else fallback keyword detector
      let numeric = mapEmotionToNumeric(analysis.emotion);
      let category = numericToCategory(numeric);

      // if HF confidence low or returned neutral and text contains strong keywords, fallback
      if ((analysis.confidence ?? 0) < 0.35) {
        const fallback = detectCategoryFromTextFallback(text);
        numeric = fallback.numeric;
        category = fallback.category;
      }

      // final ai message object - set emotion to category.key so AppContext mapping will be close
      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: supportiveResponse,
        sender: "ai",
        timestamp: new Date(),
        emotion: category.key, // e.g., "positive" or "neutral"
        sentiment: analysis.sentiment,
        severity: crisisCheck.severity,
        intent: analysis.intent,
        numericMood: Math.round((numeric + Number.EPSILON) * 10) / 10, // one decimal
      };

      setMessages((prev) => [...prev, aiMessage]);

      // Persist to app-level chat (so AppProvider can create mood entries etc.)
      addChatMessage({
        id: aiMessage.id,
        text: aiMessage.text,
        sender: "ai",
        timestamp: new Date(),
        emotion: analysis.emotion ?? category.key, // keep original HF label if present, else category key
        sentiment: aiMessage.sentiment,
        severity: aiMessage.severity,
      });

      // optional wellness follow-up for moderate severity or seeking support
      if (crisisCheck.severity === "moderate" || analysis.intent === "seeking_support") {
        await new Promise((res) => setTimeout(res, 600));
        const wellnessMsg: Message = {
          id: (Date.now() + 2).toString(),
          text: `💚 **Wellness Tip:** ${getWellnessSuggestion(analysis.emotion)}\n\nRemember, reaching out is a sign of strength. You're taking steps to care for yourself, and that's wonderful.`,
          sender: "ai",
          timestamp: new Date(),
          emotion: category.key,
          numericMood: Math.round((numeric + Number.EPSILON) * 10) / 10,
        };
        setMessages((prev) => [...prev, wellnessMsg]);
      }

      setIsLoading(false);
    } catch (error) {
      console.error("Error processing message:", error);
      // remove typing indicator
      setMessages((prev) => prev.filter((m) => !m.isTyping));

      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: "I'm having a moment of trouble processing that, but I'm here for you. Could you share what you're feeling in a different way? Or ask me anything else on your mind.",
        sender: "ai",
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, errorMessage]);
      setIsLoading(false);
    }
  };

  // existing send handler wired to the text input form
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    await sendUserText(input);
    setInput("");
  };

  const handleSuggestedPrompt = (prompt: string) => {
    // immediately send prompt as if user typed it
    sendUserText(prompt);
  };

  const handleQuickAction = (query: string) => {
    sendUserText(query);
  };

  const handleRetry = (messageId: string) => {
    const messageIndex = messages.findIndex((m) => m.id === messageId);
    if (messageIndex > 0) {
      const userMessage = messages[messageIndex - 1];
      if (userMessage.sender === "user") {
        // put the user's message back into input for editing/regenerating
        setInput(userMessage.text);
        // remove the AI reply and anything after
        setMessages((prev) => prev.slice(0, messageIndex - 1));
      }
    }
  };

  const handleFeedback = (msgId: string, type: "up" | "down") => {
    setFeedback((prev) => ({ ...prev, [msgId]: type }));
    // optionally: send feedback to server / analytics (not implemented here)
  };

  // Render helpers
  const formatTime = (d: Date) =>
    d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <Layout isAuthenticated={true} showNav={true}>
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 flex flex-col">
        {/* Crisis Alert */}
        {crisisActive && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl border-2 border-red-500">
              <div className="flex items-center gap-3 mb-4">
                <Heart className="h-7 w-7 text-red-600 animate-pulse" />
                <h2 className="text-2xl font-bold text-foreground">
                  You Matter & You're Not Alone
                </h2>
              </div>

              <p className="text-muted-foreground mb-6 leading-relaxed">
                I hear that you're going through something very difficult right now. Your life has real value, and there are people who want to help you. Please reach out to one of these resources immediately.
              </p>

              <div className="space-y-3 mb-6 p-5 bg-red-50 rounded-xl border border-red-200">
                <p className="font-bold text-foreground text-lg">
                  🆘 Crisis Support Helpline
                </p>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs text-muted-foreground">AASRA (India)</p>
                    <p className="text-xl font-bold text-red-600">+91 9820466726</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">iCall (India)</p>
                    <p className="text-xl font-bold text-red-600">9152987821</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground font-semibold">
                  Available 24/7 • Free & Confidential
                </p>
              </div>

              <div className="space-y-3 mb-6 p-5 bg-blue-50 rounded-xl border border-blue-200">
                <p className="font-bold text-foreground">
                  📍 Grounding Exercise (5-4-3-2-1)
                </p>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>🔍 5 things you can <strong>see</strong></p>
                  <p>✋ 4 things you can <strong>touch</strong></p>
                  <p>👂 3 things you can <strong>hear</strong></p>
                  <p>👃 2 things you can <strong>smell</strong></p>
                  <p>👅 1 thing you can <strong>taste</strong></p>
                </div>
              </div>

              <Button
                onClick={() => setCrisisActive(false)}
                className="w-full bg-primary hover:bg-wellness-600 h-12 font-semibold text-base"
              >
                I'm Safe & Want to Talk
              </Button>
            </div>
          </div>
        )}

        {/* Chat Container */}
        <div className="container mx-auto max-w-3xl flex-1 flex flex-col px-4 py-6">
          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto space-y-4 mb-6 pr-2">
            {messages.map((message) => {
              // Determine category badge display for AI messages:
              const cat =
                message.sender === "ai" && typeof message.numericMood === "number"
                  ? numericToCategory(message.numericMood)
                  : message.sender === "ai" && message.emotion
                  ? moodCategories.find((c) => c.key === message.emotion) ?? moodCategories[2]
                  : undefined;

              return (
                <div
                  key={message.id}
                  className={`flex ${message.sender === "user" ? "justify-end" : "justify-start"} animate-fadeIn`}
                >
                  <div
                    className={`max-w-xl px-5 py-4 rounded-2xl ${
                      message.sender === "user"
                        ? "bg-primary text-primary-foreground rounded-br-none shadow-md hover:shadow-lg transition-shadow"
                        : message.isTyping
                        ? "bg-card border border-border rounded-bl-none"
                        : "bg-card border border-border rounded-bl-none shadow-sm hover:shadow-md transition-shadow"
                    }`}
                  >
                    {message.isTyping ? (
                      <div className="flex gap-2 py-2">
                        <div className="h-3 w-3 rounded-full bg-muted-foreground animate-bounce"></div>
                        <div className="h-3 w-3 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: "0.1s" }}></div>
                        <div className="h-3 w-3 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: "0.2s" }}></div>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.text}</p>

                        {/* Emotion Tag (single, consistent) */}
                        {message.sender === "ai" && !message.isTyping && cat && (
                          <div className="mt-3 flex flex-wrap gap-2 items-center">
                            {/* main emotion badge */}
                            <Badge className="bg-primary/15 text-primary cursor-default gap-1 border-primary/30" variant="secondary">
                              <span className="text-lg mr-1">{cat.emoji}</span>
                              <span className="capitalize">{cat.label}</span>
                            </Badge>

                            {/* numeric mood bubble */}
                            {typeof message.numericMood === "number" && (
  <span className="text-xs bg-muted/20 border border-border rounded-md px-2 py-0.5 cursor-default select-none">
    {message.numericMood}/10
  </span>
)}


                            {/* sentiment badge only if it's meaningfully different from the category */}
                            {message.sentiment &&
                              message.sentiment !== cat.key &&
                              message.sentiment !== "neutral" && (
                                <Badge className="cursor-default capitalize border bg-gray-100 text-gray-700 border-gray-300" variant="secondary">
                                  {message.sentiment}
                                </Badge>
                              )}
                          </div>
                        )}

                        {/* Message Actions */}
                        {message.sender === "ai" && !message.isTyping && (
                          <div className="mt-3 flex gap-1">
                            <button
                              onClick={() => handleCopyMessage(message.id, message.text)}
                              className="p-2 hover:bg-muted rounded-lg transition-colors"
                              title="Copy message"
                            >
                              <Copy className={`h-4 w-4 ${copiedId === message.id ? "text-green-600" : "text-muted-foreground"}`} />
                            </button>

                            <button
                              onClick={() => handleFeedback(message.id, "up")}
                              className="p-2 hover:bg-muted rounded-lg transition-colors"
                              title="This was helpful"
                            >
                              <ThumbsUp className={`h-4 w-4 ${feedback[message.id] === "up" ? "text-green-600 fill-green-600" : "text-muted-foreground"}`} />
                            </button>

                            <button
                              onClick={() => handleFeedback(message.id, "down")}
                              className="p-2 hover:bg-muted rounded-lg transition-colors"
                              title="Not helpful"
                            >
                              <ThumbsDown className={`h-4 w-4 ${feedback[message.id] === "down" ? "text-red-600 fill-red-600" : "text-muted-foreground"}`} />
                            </button>

                            <button
                              onClick={() => handleRetry(message.id)}
                              className="p-2 hover:bg-muted rounded-lg transition-colors ml-auto"
                              title="Regenerate response"
                            >
                              <RotateCcw className="h-4 w-4 text-muted-foreground hover:text-primary" />
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    <p className="text-xs mt-2 opacity-60">{formatTime(message.timestamp)}</p>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Prompts & Quick Actions - Show when short conversation */}
          {messages.length <= 2 && !isLoading && (
            <div className="mb-6 space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-3 flex items-center gap-2 font-semibold">
                  <Sparkles className="h-3 w-3" />
                  SUGGESTED TOPICS
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {suggestedPrompts.map((prompt, i) => (
                    <button
                      key={i}
                      onClick={() => handleSuggestedPrompt(prompt)}
                      className="text-left p-3 rounded-xl bg-primary/5 border border-primary/20 hover:border-primary hover:bg-primary/10 transition-all text-sm text-foreground font-medium hover:shadow-sm"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs text-muted-foreground mb-3 flex items-center gap-2 font-semibold">
                  <Zap className="h-3 w-3" />
                  QUICK ACTIONS
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {quickActions.map((action, i) => (
                    <button
                      key={i}
                      onClick={() => handleQuickAction(action.query)}
                      className="flex flex-col items-center gap-2 p-3 rounded-xl bg-muted/50 hover:bg-muted border border-border/50 hover:border-primary/50 transition-all text-xs font-medium text-foreground hover:shadow-sm"
                    >
                      <span className="text-2xl">{action.icon}</span>
                      <span className="text-center">{action.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Wellness Reminder */}
          {!crisisActive && messages.length > 4 && (
            <div className="mb-6 p-4 bg-gradient-to-r from-wellness-50 to-primary/5 border border-wellness-200 rounded-xl flex gap-3 animate-fadeIn">
              <Lightbulb className="h-5 w-5 text-wellness-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-wellness-700 mb-1">💚 Wellness Reminder</p>
                <p className="text-wellness-600 text-xs">
                  You're doing great by exploring your feelings. Remember: small steps lead to big changes. Be patient and kind to yourself.
                </p>
              </div>
            </div>
          )}

          {/* Input Area */}
          <form onSubmit={handleSendMessage} className="flex gap-3">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Share what's on your mind... I'm here to listen 💙"
              className="flex-1 h-12 rounded-full pl-6 pr-4 text-base bg-card border-border/50 focus:border-primary focus:ring-1 focus:ring-primary/20"
              disabled={isLoading || crisisActive}
            />
            <Button
              type="submit"
              disabled={isLoading || !input.trim() || crisisActive}
              className="bg-primary hover:bg-wellness-600 text-primary-foreground gap-2 h-12 px-7 rounded-full font-semibold shadow-md hover:shadow-lg transition-all"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>

          {/* Status Indicator */}
          {isLoading && (
            <p className="text-xs text-muted-foreground text-center mt-3 flex items-center justify-center gap-2 animate-fadeIn">
              <Brain className="h-3 w-3 animate-pulse" />
              <span>MindCare is thinking and understanding you...</span>
            </p>
          )}
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }
      `}</style>
    </Layout>
  );
}
