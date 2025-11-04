import React from "react";
import { Layout } from "@/components/Layout";
import {
  TrendingUp,
  Heart,
  Brain,
  Zap,
  Trophy,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { useAppContext } from "@/contexts/AppContext";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

// Map numeric mood (0–10) → category (1–5)
const mapMoodCategory = (mood: number) => {
  if (mood <= 2) return { value: 1, emoji: "😭", label: "Very Low" };
  if (mood <= 4) return { value: 2, emoji: "😢", label: "Low" };
  if (mood <= 6) return { value: 3, emoji: "😐", label: "Neutral" };
  if (mood <= 8) return { value: 4, emoji: "🙂", label: "Positive" };
  return { value: 5, emoji: "🥰", label: "Elated" };
};

// Mood scale legend (5 categories)
const moodLegend = [
  { value: 1, emoji: "😭", label: "Very Low" },
  { value: 2, emoji: "😢", label: "Low" },
  { value: 3, emoji: "😐", label: "Neutral" },
  { value: 4, emoji: "🙂", label: "Positive" },
  { value: 5, emoji: "🥰", label: "Elated" },
];

export default function Dashboard() {
  const {
    moodEntries,
    getAverageMood,
    getTotalChats,
    journalEntries,
    getCurrentStreak,
    getEmotionStats,
  } = useAppContext();

  const averageMood = getAverageMood();
  const totalChats = getTotalChats();
  const currentStreak = getCurrentStreak();
  const emotionStats = getEmotionStats();

  // Ensure local date sorting
  const sortedMoods = [...moodEntries].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const chartData = sortedMoods.map((entry) => ({
    date: new Date(entry.date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
    }),
    mood: entry.mood ?? 5,
    category: mapMoodCategory(entry.mood ?? 5),
  }));

  const moodTrend =
    sortedMoods.length >= 2
      ? sortedMoods[sortedMoods.length - 1].mood - sortedMoods[0].mood
      : 0;

  // Custom tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const numeric = payload[0].value;
      const { emoji, label: category } = mapMoodCategory(numeric);
      return (
        <div className="bg-card border border-border rounded-lg p-3 shadow-sm">
          <p className="text-sm font-semibold text-foreground mb-1">{label}</p>
          <p className="text-lg">
            {emoji} {category} — Avg:{" "}
            <span className="font-semibold">{numeric.toFixed(1)}/10</span>
          </p>
        </div>
      );
    }
    return null;
  };

  const getMoodMeaning = (avg: number) => {
    const { emoji, label } = mapMoodCategory(avg);
    return `${emoji} ${label}`;
  };

  return (
    <Layout isAuthenticated showNav>
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <div className="mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-2">
              📊 Your Wellness Dashboard
            </h1>
            <p className="text-muted-foreground">
              Track your emotional journey and wellness progress over time
            </p>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            <div className="bg-card rounded-lg p-6 border border-border">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground font-medium">
                  Avg Mood
                </p>
                {moodTrend > 0 ? (
                  <ArrowUp className="h-4 w-4 text-green-600" />
                ) : (
                  <ArrowDown className="h-4 w-4 text-red-600" />
                )}
              </div>
              <p className="text-4xl font-bold text-wellness-600 mb-1">
                {averageMood.toFixed(1)}
              </p>
              <p className="text-xs text-muted-foreground">
                out of 10 ({getMoodMeaning(averageMood)})
              </p>
            </div>

            <div className="bg-card rounded-lg p-6 border border-border">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground font-medium">
                  Chats
                </p>
                <Brain className="h-5 w-5 text-primary opacity-60" />
              </div>
              <p className="text-4xl font-bold text-primary mb-1">
                {totalChats}
              </p>
              <p className="text-xs text-muted-foreground">
                conversations with MindCare
              </p>
            </div>

            <div className="bg-card rounded-lg p-6 border border-border">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground font-medium">
                  Entries
                </p>
                <Heart className="h-5 w-5 text-secondary opacity-60" />
              </div>
              <p className="text-4xl font-bold text-secondary mb-1">
                {journalEntries.length}
              </p>
              <p className="text-xs text-muted-foreground">reflections</p>
            </div>

            <div className="bg-card rounded-lg p-6 border border-border">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground font-medium">
                  Streak
                </p>
                <Zap className="h-5 w-5 text-accent opacity-60" />
              </div>
              <p className="text-4xl font-bold text-accent mb-1">
                {currentStreak}
              </p>
              <p className="text-xs text-muted-foreground">days active</p>
            </div>

            <div className="bg-card rounded-lg p-6 border border-border">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground font-medium">
                  Peak Day
                </p>
                <Trophy className="h-5 w-5 text-wellness-500 opacity-60" />
              </div>
              <p className="text-2xl font-bold text-foreground mb-1">
                {moodEntries.length > 0
                  ? moodEntries.reduce((max, e) =>
                      e.mood > max.mood ? e : max
                    ).date
                  : "N/A"}
              </p>
              <p className="text-xs text-muted-foreground">highest mood score</p>
            </div>
          </div>

          {/* Mood Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            <div className="lg:col-span-2 bg-card rounded-lg p-8 border border-border">
              <h2 className="text-lg font-semibold text-foreground mb-6 flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Weekly Mood Trend
              </h2>

              {chartData.length === 0 ? (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  No mood data yet — chat with MindCare to start tracking.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart
                    data={chartData}
                    margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorMood" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor="hsl(var(--primary))"
                          stopOpacity={0.5}
                        />
                        <stop
                          offset="95%"
                          stopColor="hsl(var(--primary))"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.1} />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis
                      domain={[0, 10]}
                      tickFormatter={(tick) =>
                        mapMoodCategory(tick).emoji
                      }
                      tick={{ fontSize: 16 }}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="mood"
                      stroke="hsl(var(--primary))"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorMood)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}

              {/* Mood Meaning Summary */}
              <div className="mt-6 text-center text-sm text-muted-foreground">
                <p>
                  Your average mood this week:{" "}
                  <span className="font-semibold text-foreground">
                    {getMoodMeaning(averageMood)}
                  </span>{" "}
                  ({averageMood.toFixed(1)}/10)
                </p>
              </div>

              {/* Emoji Legend */}
              <div className="mt-6 flex justify-between text-xs sm:text-sm bg-muted/30 p-3 rounded-lg border border-border/50">
                {moodLegend.map((m) => (
                  <div
                    key={m.value}
                    className="flex flex-col items-center gap-1 w-full"
                  >
                    <span className="text-lg">{m.emoji}</span>
                    <span className="text-muted-foreground">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Emotions */}
            <div className="bg-card rounded-lg p-8 border border-border">
              <h2 className="text-lg font-semibold text-foreground mb-6">
                Top Emotions
              </h2>
              <div className="space-y-4">
                {emotionStats.length === 0 ? (
                  <div className="text-muted-foreground">
                    No emotion data yet.
                  </div>
                ) : (
                  emotionStats.slice(0, 5).map((stat, i) => (
                    <div key={i}>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-sm font-medium text-foreground capitalize">
                          {stat.emotion}
                        </span>
                        <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-1 rounded">
                          {stat.count}
                        </span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-primary to-accent rounded-full transition-all"
                          style={{
                            width: `${
                              (stat.count /
                                Math.max(
                                  ...emotionStats.map((s) => s.count),
                                  1
                                )) *
                              100
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
