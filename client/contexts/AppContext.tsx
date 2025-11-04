// contexts/AppContent.tsx
import React, { createContext, useContext, useState, ReactNode, useEffect } from "react";

export interface MoodEntry {
  id: string;
  date: string; // YYYY-MM-DD (local)
  mood: number; // 0-10 numeric for charts
  emotion: string; // one of veryLow|low|neutral|positive|elated
  sentiment?: string;
  messageCount?: number;
}

export interface JournalEntry {
  id: string;
  date: string;
  title: string;
  content: string;
  moodRating: number;
  moodTag: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  sender: "user" | "ai";
  timestamp: Date;
  emotion?: string;
  sentiment?: string;
  severity?: string;
  intent?: string;
}

export interface UserProfile {
  name: string;
  email: string;
  avatar?: string;
  theme: "light" | "dark";
  notificationsEnabled: boolean;
  privacyLevel: "public" | "private" | "friends";
}

interface AppContextType {
  moodEntries: MoodEntry[];
  addMoodEntry: (entry: MoodEntry) => void;
  updateMoodEntry: (id: string, entry: Partial<MoodEntry>) => void;

  journalEntries: JournalEntry[];
  addJournalEntry: (entry: JournalEntry) => void;
  deleteJournalEntry: (id: string) => void;
  updateJournalEntry: (id: string, entry: Partial<JournalEntry>) => void;

  chatMessages: ChatMessage[];
  addChatMessage: (message: ChatMessage) => void;
  clearChatHistory: () => void;

  userProfile: UserProfile;
  updateUserProfile: (updates: Partial<UserProfile>) => void;

  getTotalChats: () => number;
  getAverageMood: () => number;
  getCurrentStreak: () => number;
  getEmotionStats: () => Array<{ emotion: string; count: number }>;

  isLoading: boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const defaultUserProfile: UserProfile = {
  name: "User",
  email: "user@example.com",
  avatar: "👤",
  theme: "light",
  notificationsEnabled: true,
  privacyLevel: "private",
};

const STORAGE_KEY = "mindcare_app_data";

interface StoredData {
  moodEntries: MoodEntry[];
  journalEntries: JournalEntry[];
  chatMessages: ChatMessage[];
  userProfile: UserProfile;
}

function getStoredData(): StoredData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed.chatMessages) {
        parsed.chatMessages = parsed.chatMessages.map((m: any) => ({
          ...m,
          timestamp: new Date(m.timestamp),
        }));
      }
      return parsed;
    }
  } catch (error) {
    console.error("Error loading stored data:", error);
  }

  return {
    moodEntries: [],
    journalEntries: [],
    chatMessages: [],
    userProfile: defaultUserProfile,
  };
}

function saveDataToStorage(data: StoredData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Error saving to localStorage:", error);
  }
}

/** Convert category -> numeric mood (0-10) so charts keep same scale.
 *  Mapping chosen so distribution remains intuitive:
 *   veryLow -> 2
 *   low -> 4
 *   neutral -> 6
 *   positive -> 8
 *   elated -> 10
 */
function mapEmotionToMood(emotion?: string): number {
  if (!emotion) return 6; // neutral fallback
  const e = emotion.toLowerCase();
  switch (e) {
    case "verylow":
    case "verylow":
    case "veryLow":
    case "veryLow":
    case "verylow":
      return 2;
    case "veryLow":
    case "very-low":
      return 2;
    case "low":
    case "sadness":
      return 4;
    case "neutral":
      return 6;
    case "positive":
      return 8;
    case "elated":
      return 10;
    default:
      // if incoming is one of the five named exactly:
      if (e === "verylow" || e === "very-low" || e === "very_low") return 2;
      if (e === "low") return 4;
      if (e === "neutral") return 6;
      if (e === "positive") return 8;
      if (e === "elated") return 10;
      return 6;
  }
}

// helper to safely get local date string YYYY-MM-DD (client's local date)
function getLocalDateString(date = new Date()): string {
  const d = date;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [moodEntries, setMoodEntries] = useState<MoodEntry[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile>(defaultUserProfile);

  useEffect(() => {
    const stored = getStoredData();
    setMoodEntries(stored.moodEntries || []);
    setJournalEntries(stored.journalEntries || []);
    setChatMessages(stored.chatMessages || []);
    setUserProfile(stored.userProfile || defaultUserProfile);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!isLoading) {
      saveDataToStorage({
        moodEntries,
        journalEntries,
        chatMessages,
        userProfile,
      });
    }
  }, [moodEntries, journalEntries, chatMessages, userProfile, isLoading]);

  const addMoodEntry = (entry: MoodEntry) => {
    setMoodEntries((prev) => [entry, ...prev]);
  };

  const updateMoodEntry = (id: string, updates: Partial<MoodEntry>) => {
    setMoodEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
  };

  const addJournalEntry = (entry: JournalEntry) => setJournalEntries((p) => [entry, ...p]);
  const deleteJournalEntry = (id: string) => setJournalEntries((p) => p.filter((x) => x.id !== id));
  const updateJournalEntry = (id: string, updates: Partial<JournalEntry>) =>
    setJournalEntries((p) => p.map((j) => (j.id === id ? { ...j, ...updates } : j)));

  const addChatMessage = (message: ChatMessage) => {
    setChatMessages((prev) => [...prev, message]);

    // If AI message has an emotion (we expect analyzeText -> emotion being one of the five categories),
    // create a mood entry for today's date (local)
    if (message.sender === "ai" && message.emotion) {
      const today = getLocalDateString();

      // count existing messages for today to set messageCount
      const todayCount = moodEntries.filter((m) => m.date === today).length;

      const moodValue = mapEmotionToMood(message.emotion);

      const newEntry: MoodEntry = {
        id: `${today}-${Date.now()}`,
        date: today,
        mood: moodValue,
        emotion: message.emotion,
        sentiment: message.sentiment,
        messageCount: todayCount + 1,
      };

      setMoodEntries((prev) => [newEntry, ...prev]);
    }
  };

  const clearChatHistory = () => setChatMessages([]);

  const updateUserProfile = (updates: Partial<UserProfile>) => setUserProfile((p) => ({ ...p, ...updates }));

  const getTotalChats = () => chatMessages.length;

  const getAverageMood = () => {
    if (moodEntries.length === 0) return 0;
    const sum = moodEntries.reduce((acc, e) => acc + (e.mood || 0), 0);
    return Math.round((sum / moodEntries.length) * 10) / 10;
  };

  const getCurrentStreak = () => {
    if (moodEntries.length === 0) return 0;

    const uniqueDates = Array.from(new Set(moodEntries.map((m) => m.date))).sort((a, b) => b.localeCompare(a)); // descending
    let streak = 0;
    const fmt = (d: Date) => {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    };

    for (let i = 0; ; i++) {
      const day = new Date();
      day.setDate(day.getDate() - i);
      const dayStr = fmt(day);
      if (uniqueDates.includes(dayStr)) streak++;
      else break;
    }
    return streak;
  };

  const getEmotionStats = () => {
    const stats: Record<string, number> = {};
    moodEntries.forEach((entry) => {
      const em = entry.emotion || "neutral";
      stats[em] = (stats[em] || 0) + 1;
    });
    return Object.entries(stats).map(([emotion, count]) => ({ emotion, count })).sort((a, b) => b.count - a.count);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-4xl mb-4">💙</div>
          <p className="text-muted-foreground">Loading MindCare...</p>
        </div>
      </div>
    );
  }

  return (
    <AppContext.Provider
      value={{
        moodEntries,
        addMoodEntry,
        updateMoodEntry,
        journalEntries,
        addJournalEntry,
        deleteJournalEntry,
        updateJournalEntry,
        chatMessages,
        addChatMessage,
        clearChatHistory,
        userProfile,
        updateUserProfile,
        getTotalChats,
        getAverageMood,
        getCurrentStreak,
        getEmotionStats,
        isLoading: false,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used within AppProvider");
  return ctx;
}
