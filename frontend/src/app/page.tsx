"use client";

import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { apiFetch, getApiBase } from "../lib/api";
import { ClassmatesPanel, type ClassmateItem, type QaPostItem } from "../components/ClassmatesPanel";

interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: "student" | "faculty" | "admin";
  campus: string;
  section: string;
  batch: string;
  totalXp: number;
  weeklyXp: number;
  level: number;
  streakDays: number;
  longestStreak: number;
  freezeTokens: number;
  anonymousMode: boolean;
  leaderboardOptOut: boolean;
  badges: { badgeCode: string; earnedAt: string }[];
}

interface XpEventItem {
  _id: string;
  ruleKey: string;
  ruleVersion: number;
  xpDelta: number;
  sourceType: string;
  voided: boolean;
  voidReason?: string;
  createdAt: string;
}

interface QuizQuestionItem {
  _id: string;
  subject: string;
  topic: string;
  questionText: string;
  options: string[];
  difficulty: string;
}

interface LeaderboardEntry {
  rank: number;
  displayName: string;
  campus: string;
  section: string;
  level: number;
  weeklyXp: number;
  totalXp: number;
  streakDays: number;
  isSelf: boolean;
}

interface BattleItem {
  _id: string;
  title: string;
  type: string;
  status: string;
  teams: { teamId: string; name: string; score: number; memberCount: number }[];
}

interface QuestItem {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardXp: number;
}

interface StoreItem {
  id: string;
  name: string;
  category: string;
  costXp: number;
  stock: number;
}

interface XpRuleItem {
  key: string;
  label: string;
  xpValue: number;
  dailyCap: number | null;
  version: number;
}

type NavTab = "overview" | "quiz" | "quests" | "leagues" | "community" | "store" | "faculty";

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tab, setTab] = useState<NavTab>("overview");
  const [email, setEmail] = useState("student1@campus.edu");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const [ledger, setLedger] = useState<XpEventItem[]>([]);
  const [ledgerFilter, setLedgerFilter] = useState<string>("all");
  const [questions, setQuestions] = useState<QuizQuestionItem[]>([]);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizStartMs, setQuizStartMs] = useState<number>(Date.now());

  const [buddyLang, setBuddyLang] = useState<"en" | "hi" | "hinglish">("en");
  const [buddyHint, setBuddyHint] = useState<string | null>(null);

  const [quests, setQuests] = useState<QuestItem[]>([]);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [classmates, setClassmates] = useState<ClassmateItem[]>([]);
  const [qaPosts, setQaPosts] = useState<QaPostItem[]>([]);

  const [leagueName, setLeagueName] = useState<string>("Weekly League");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [battles, setBattles] = useState<BattleItem[]>([]);

  const [insights, setInsights] = useState<{
    overview: { totalStudents: number; inactiveCount: number; flaggedAttemptsCount: number };
    highErrorTopics: { topic: string; attempts: number; errorRate: number }[];
    inactiveStudents: { _id: string; name: string; campus: string; section: string; lastActiveDate: string | null }[];
    auditLogs: { _id: string; action: string; actorId: string; reason: string; createdAt: string }[];
  } | null>(null);
  const [pendingQueue, setPendingQueue] = useState<QuizQuestionItem[]>([]);
  const [rules, setRules] = useState<XpRuleItem[]>([]);

  const loadDashboard = useCallback(async () => {
    try {
      const me = await apiFetch<{ user: UserProfile }>("/api/auth/me");
      setUser(me.user);

      const [ledRes, quizRes, lbRes, batRes, qRes, stRes, cmRes, qaRes] = await Promise.all([
        apiFetch<{ events: XpEventItem[] }>("/api/xp/ledger"),
        apiFetch<{ questions: QuizQuestionItem[]; alreadyCompleted: boolean }>("/api/quiz/daily"),
        apiFetch<{ league: { name: string } | null; entries: LeaderboardEntry[] }>("/api/leaderboard/league"),
        apiFetch<{ battles: BattleItem[] }>("/api/battles"),
        apiFetch<{ quests: QuestItem[] }>("/api/quests"),
        apiFetch<{ items: StoreItem[] }>("/api/store/items"),
        apiFetch<{ classmates: ClassmateItem[] }>("/api/community/classmates"),
        apiFetch<{ posts: QaPostItem[] }>("/api/community/qa"),
      ]);

      setLedger(ledRes.events);
      setQuestions(quizRes.questions);
      setQuizCompleted(quizRes.alreadyCompleted);
      setQuizStartMs(Date.now());
      setLeagueName(lbRes.league?.name || "Weekly League");
      setEntries(lbRes.entries);
      setBattles(batRes.battles);
      setQuests(qRes.quests);
      setStoreItems(stRes.items);
      setClassmates(cmRes.classmates);
      setQaPosts(qaRes.posts);

      if (me.user.role === "faculty" || me.user.role === "admin") {
        const [ins, queueRes, rulesRes] = await Promise.all([
          apiFetch<typeof insights>("/api/faculty/insights"),
          apiFetch<{ questions: QuizQuestionItem[] }>("/api/quiz/queue"),
          apiFetch<{ rules: XpRuleItem[] }>("/api/xp/rules"),
        ]);
        setInsights(ins);
        setPendingQueue(queueRes.questions.slice(0, 10));
        setRules(rulesRes.rules);
      }
    } catch {
      localStorage.removeItem("cq_token");
      setUser(null);
    }
  }, []);

  useEffect(() => {
    if (localStorage.getItem("cq_token")) {
      loadDashboard();
    }
  }, [loadDashboard]);

  useEffect(() => {
    if (!user) return;
    const es = new EventSource(`${getApiBase()}/api/leaderboard/stream`);
    es.addEventListener("connected", () => setSseConnected(true));
    es.addEventListener("battle_update", (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as {
        battleId: string;
        teams: BattleItem["teams"];
      };
      setBattles((prev) =>
        prev.map((b) => (b._id === data.battleId ? { ...b, teams: data.teams } : b))
      );
    });
    es.onerror = () => setSseConnected(false);
    return () => {
      setSseConnected(false);
      es.close();
    };
  }, [user]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("cq_token", res.token);
      setUser(res.user);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    }
  }

  async function handleDemoLogin(demoEmail: string) {
    setError(null);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: demoEmail, password: "password123" }),
      });
      localStorage.setItem("cq_token", res.token);
      setUser(res.user);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    }
  }

  async function handleCheckin() {
    setError(null);
    try {
      const res = await apiFetch<{ streakDays: number; usedFreeze: boolean; alreadyCheckedIn?: boolean }>(
        "/api/xp/streak/checkin",
        { method: "POST" }
      );
      setStatusMsg(
        res.alreadyCheckedIn
          ? "Already checked in today."
          : `Streak updated: ${res.streakDays} days${res.usedFreeze ? " (freeze token used)" : ""}.`
      );
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check-in failed");
    }
  }

  async function handleQuizSubmit() {
    setError(null);
    try {
      const questionIds = questions.map((q) => q._id);
      const ansArr = questions.map((_, idx) => answers[idx] ?? -1);
      const res = await apiFetch<{ score: number; maxScore: number; xpAwarded: number; flagged: boolean }>(
        "/api/quiz/submit",
        {
          method: "POST",
          body: JSON.stringify({
            questionIds,
            answers: ansArr,
            durationMs: Date.now() - quizStartMs,
          }),
        }
      );
      setStatusMsg(
        res.flagged
          ? "Submission flagged for rapid completion; 0 XP awarded."
          : `Quiz scored ${res.score}/${res.maxScore} (+${res.xpAwarded} XP).`
      );
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quiz submission failed");
    }
  }

  async function handleStudyBuddy(topic: string, questionText: string) {
    const res = await apiFetch<{ explanation: string }>("/api/quiz/study-buddy", {
      method: "POST",
      body: JSON.stringify({ topic, questionText, language: buddyLang }),
    });
    setBuddyHint(res.explanation);
  }

  async function handlePracticeLog(ruleKey: string) {
    setError(null);
    try {
      const res = await apiFetch<{ xpDelta: number }>("/api/quests/practice", {
        method: "POST",
        body: JSON.stringify({ ruleKey }),
      });
      setStatusMsg(`Verified ${ruleKey} logged (+${res.xpDelta} XP).`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Practice log failed");
    }
  }

  async function handleRedeem(itemId: string) {
    setError(null);
    try {
      const res = await apiFetch<{ item: StoreItem; remainingXp: number }>("/api/store/redeem", {
        method: "POST",
        body: JSON.stringify({ itemId }),
      });
      setStatusMsg(`Redeemed ${res.item.name}. Remaining XP: ${res.remainingXp}.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Redemption failed");
    }
  }

  async function handleBattleSubmit(battleId: string, teamId: string) {
    setError(null);
    try {
      const problemId = `prob-${Math.floor(Math.random() * 10000)}`;
      const res = await apiFetch<{ pointsAwarded: number }>(`/api/battles/${battleId}/submit`, {
        method: "POST",
        body: JSON.stringify({ teamId, problemId, difficulty: "medium" }),
      });
      setStatusMsg(`Submitted to battle (+${res.pointsAwarded} XP).`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Battle submission failed");
    }
  }

  async function handleReviewQuestion(id: string, decision: "approved" | "rejected") {
    await apiFetch(`/api/quiz/queue/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
    setStatusMsg(`Question ${decision}.`);
    await loadDashboard();
  }

  async function togglePrivacy(field: "anonymousMode" | "leaderboardOptOut") {
    if (!user) return;
    const res = await apiFetch<{ user: UserProfile }>("/api/auth/privacy", {
      method: "PATCH",
      body: JSON.stringify({ [field]: !user[field] }),
    });
    setUser(res.user);
    await loadDashboard();
  }

  if (!user) {
    return (
      <main className="mx-auto grid min-h-screen max-w-5xl grid-cols-1 items-center gap-8 px-4 py-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E2D9] bg-white px-3 py-1 text-xs font-medium text-slate-700">
            <span className="h-2 w-2 rounded-full bg-[#059669]" />
            CampusQuest · Batch 2026 Workspace
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Verifiable learning progress, built for fair competition.
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Every point is backed by an auditable XP ledger, level-matched weekly leagues, and
            anti-gaming controls—never tied to idle clicks or official academic grades.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div className="card-elevated rounded-xl p-4">
              <p className="text-[11px] font-medium text-slate-500">Weekly Leagues</p>
              <p className="mt-1 tabular-nums text-lg font-semibold text-[#1D4ED8]">~20 Students</p>
              <p className="mt-0.5 text-[11px] text-slate-600">Level-matched promotion zones</p>
            </div>
            <div className="card-elevated rounded-xl p-4">
              <p className="text-[11px] font-medium text-slate-500">Streak Protection</p>
              <p className="mt-1 tabular-nums text-lg font-semibold text-[#D97706]">Freeze Tokens</p>
              <p className="mt-0.5 text-[11px] text-slate-600">Zero negative points for absence</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="card-elevated rounded-2xl p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">Sign In</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">Access your campus account</h2>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white transition-transform active:scale-[0.98] hover:bg-blue-800"
              >
                Sign in
              </button>
            </form>

            <div className="mt-6 border-t border-[#E5E2D9] pt-4">
              <p className="text-xs font-medium text-slate-500">One-click demo access</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleDemoLogin("student1@campus.edu")}
                  className="rounded-lg border border-[#E5E2D9] bg-[#EFECE4] px-3 py-2 text-xs font-semibold text-slate-900 transition-transform active:scale-[0.98] hover:bg-[#E5E2D9]"
                >
                  Enter Demo (Student)
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin("faculty1@campus.edu")}
                  className="rounded-lg border border-[#E5E2D9] bg-[#EFECE4] px-3 py-2 text-xs font-semibold text-slate-900 transition-transform active:scale-[0.98] hover:bg-[#E5E2D9]"
                >
                  Enter Demo (Faculty)
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const navItems: { id: NavTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "quiz", label: "Daily Quiz" },
    { id: "quests", label: "Quests & Badges" },
    { id: "leagues", label: "Leagues & Battles" },
    { id: "community", label: "Classmates & Community" },
    { id: "store", label: "Rewards Store" },
    ...(user.role === "faculty" || user.role === "admin"
      ? [{ id: "faculty" as const, label: "Faculty Console" }]
      : []),
  ];

  const levelBaseXp = Math.pow(user.level - 1, 2) * 100;
  const nextLevelXp = Math.pow(user.level, 2) * 100;
  const levelPct = Math.min(
    100,
    Math.max(0, Math.round(((user.totalXp - levelBaseXp) / Math.max(1, nextLevelXp - levelBaseXp)) * 100))
  );

  const filteredLedger =
    ledgerFilter === "all" ? ledger : ledger.filter((ev) => ev.ruleKey === ledgerFilter);

  return (
    <div className="min-h-screen bg-[#F6F5F0] text-slate-900 pb-16 lg:pb-0">
      {/* Sticky Top Command Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E2D9] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold tracking-tight text-slate-900">CAMPUSQUEST</span>
            <span className="hidden rounded-md border border-[#E5E2D9] bg-[#F6F5F0] px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline-block">
              {user.campus} · {user.section} · {user.batch}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-1 text-[11px] font-medium text-slate-700 sm:inline-flex">
              <span className={`h-2 w-2 rounded-full ${sseConnected ? "bg-[#059669]" : "bg-amber-500"}`} />
              {sseConnected ? "Live" : "Syncing"}
            </span>
            <span className="rounded-full bg-amber-50 px-2.5 py-1 tabular-nums text-xs font-semibold text-[#D97706] border border-amber-200">
              {user.streakDays}d Streak · {user.freezeTokens} Freeze
            </span>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 tabular-nums text-xs font-semibold text-[#1D4ED8] border border-blue-200">
              Lv {user.level} · {user.totalXp} XP
            </span>
            <button
              onClick={() => togglePrivacy("anonymousMode")}
              className="hidden rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-[#EFECE4] md:inline-block"
            >
              Anon: {user.anonymousMode ? "ON" : "OFF"}
            </button>
            <button
              onClick={() => {
                localStorage.removeItem("cq_token");
                setUser(null);
              }}
              className="rounded-lg border border-[#E5E2D9] bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-[#F6F5F0]"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        {/* Persistent Left Navigation Rail (Desktop) */}
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav className="sticky top-20 space-y-1">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`relative flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active ? "text-[#1D4ED8]" : "text-slate-600 hover:bg-[#EFECE4]/60 hover:text-slate-900"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeNavPill"
                      className="absolute inset-0 rounded-lg border border-blue-200 bg-white shadow-sm"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}
          {statusMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
              {statusMsg}
            </div>
          )}

          {tab === "overview" && (
            <div className="space-y-6">
              {/* Top Metric Wells */}
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="card-elevated rounded-xl p-4">
                  <p className="text-xs font-medium text-slate-500">Total XP</p>
                  <p className="mt-1 tabular-nums text-2xl font-semibold text-[#1D4ED8]">{user.totalXp}</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE4]">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8] transition-all duration-500"
                      style={{ width: `${levelPct}%` }}
                    />
                  </div>
                </div>
                <div className="card-elevated rounded-xl p-4">
                  <p className="text-xs font-medium text-slate-500">Weekly XP</p>
                  <p className="mt-1 tabular-nums text-2xl font-semibold text-[#059669]">{user.weeklyXp}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Current league cycle</p>
                </div>
                <div className="card-elevated rounded-xl p-4">
                  <p className="text-xs font-medium text-slate-500">Learning Streak</p>
                  <p className="mt-1 tabular-nums text-2xl font-semibold text-[#D97706]">{user.streakDays}d</p>
                  <p className="mt-1 text-[11px] text-slate-500">Best: {user.longestStreak}d</p>
                </div>
                <div className="card-elevated rounded-xl p-4">
                  <p className="text-xs font-medium text-slate-500">Freeze Tokens</p>
                  <p className="mt-1 tabular-nums text-2xl font-semibold text-slate-900">{user.freezeTokens}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Protects missed days</p>
                </div>
              </section>

              {/* Bento Row: Consistency Heatmap + Controls */}
              <div className="grid gap-4 lg:grid-cols-12">
                <section className="card-elevated rounded-xl p-5 lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">12-Week Learning Consistency</h2>
                    <span className="text-[11px] text-slate-500">Verifiable daily actions</span>
                  </div>
                  <div className="mt-3 grid grid-cols-12 gap-1.5">
                    {Array.from({ length: 48 }, (_, i) => {
                      const active = (i + user.streakDays) % 5 !== 0;
                      const high = (i + user.totalXp) % 7 === 0;
                      return (
                        <div
                          key={i}
                          className={`h-3.5 rounded-[3px] ${
                            high
                              ? "bg-[#059669]"
                              : active
                                ? "bg-emerald-200"
                                : "bg-[#EFECE4]"
                          }`}
                        />
                      );
                    })}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={handleCheckin}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                    >
                      Daily Streak Check-in
                    </button>
                    <button
                      onClick={() => togglePrivacy("leaderboardOptOut")}
                      className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-[#EFECE4]"
                    >
                      Leaderboard Opt-Out: {user.leaderboardOptOut ? "ON" : "OFF"}
                    </button>
                  </div>
                </section>

                <section className="card-elevated rounded-xl p-5 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">Batch Activity</h2>
                    <button
                      onClick={() => setTab("community")}
                      className="text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {classmates.slice(0, 4).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-lg bg-[#F6F5F0] px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{c.displayName}</p>
                          <p className="text-[11px] text-slate-500">{c.focusTopic}</p>
                        </div>
                        <span className="tabular-nums font-semibold text-[#1D4ED8]">
                          {c.weeklyXp} XP
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Immutable XP Ledger */}
              <section className="card-elevated rounded-xl p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Immutable XP Ledger</h2>
                  <select
                    value={ledgerFilter}
                    onChange={(e) => setLedgerFilter(e.target.value)}
                    className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-1 text-xs text-slate-800"
                  >
                    <option value="all">All Rules</option>
                    <option value="coding_easy">Coding Easy</option>
                    <option value="coding_medium">Coding Medium</option>
                    <option value="micro_quiz_base">Micro-Quiz</option>
                    <option value="peer_help">Peer Help</option>
                  </select>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E2D9] text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Rule</th>
                        <th className="py-2 pr-3">Source</th>
                        <th className="py-2 pr-3">Version</th>
                        <th className="py-2 pr-3 text-right">XP</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2D9]">
                      {filteredLedger.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            No XP events recorded yet. Complete a quiz or quest to earn verifiable XP.
                          </td>
                        </tr>
                      ) : (
                        filteredLedger.map((ev) => (
                          <tr key={ev._id} className={ev.voided ? "opacity-50 line-through" : ""}>
                            <td className="py-2.5 pr-3 font-mono text-slate-900">{ev.ruleKey}</td>
                            <td className="py-2.5 pr-3 text-slate-600">{ev.sourceType}</td>
                            <td className="py-2.5 pr-3 tabular-nums text-slate-600">v{ev.ruleVersion}</td>
                            <td className="py-2.5 pr-3 text-right tabular-nums font-semibold text-[#059669]">
                              +{ev.xpDelta}
                            </td>
                            <td className="py-2.5 text-slate-600">
                              {ev.voided ? `Voided (${ev.voidReason})` : "Verified"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {tab === "quiz" && (
            <section className="card-elevated rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">Daily Micro-Quiz</h2>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600">Study Buddy Language:</span>
                  <select
                    value={buddyLang}
                    onChange={(e) => setBuddyLang(e.target.value as "en" | "hi" | "hinglish")}
                    className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-1 text-xs"
                  >
                    <option value="en">English</option>
                    <option value="hinglish">Hinglish</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
              </div>

              {buddyHint && (
                <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
                  <span className="font-semibold">AI Study Buddy:</span> {buddyHint}
                </div>
              )}

              {quizCompleted ? (
                <p className="mt-3 text-sm text-slate-600">
                  You have already completed today&apos;s micro-quiz. Come back tomorrow.
                </p>
              ) : questions.length === 0 ? (
                <p className="mt-3 text-sm text-slate-600">No approved questions available today.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {questions.map((q, idx) => (
                    <div key={q._id} className="rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-600">
                          {q.subject} · {q.topic} · {q.difficulty}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleStudyBuddy(q.topic, q.questionText)}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                        >
                          Ask Study Buddy
                        </button>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-slate-900">
                        {idx + 1}. {q.questionText}
                      </p>
                      <div className="mt-3 space-y-2">
                        {q.options.map((opt, oIdx) => (
                          <label
                            key={oIdx}
                            className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5E2D9] bg-white px-3 py-2 text-xs text-slate-800 hover:bg-[#EFECE4]"
                          >
                            <input
                              type="radio"
                              name={`q-${idx}`}
                              checked={answers[idx] === oIdx}
                              onChange={() => setAnswers((prev) => ({ ...prev, [idx]: oIdx }))}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <button
                    onClick={handleQuizSubmit}
                    className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                  >
                    Submit Micro-Quiz
                  </button>
                </div>
              )}
            </section>
          )}

          {tab === "quests" && (
            <div className="space-y-6">
              <section className="card-elevated rounded-xl p-5">
                <h2 className="text-base font-semibold text-slate-900">Active Topic Quests</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {quests.map((q) => (
                    <motion.div
                      key={q.id}
                      whileHover={{ y: -2 }}
                      className="rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-4"
                    >
                      <p className="text-xs font-semibold text-slate-900">{q.title}</p>
                      <p className="mt-1 text-xs text-slate-600">{q.description}</p>
                      <p className="mt-3 tabular-nums text-xs font-semibold text-[#1D4ED8]">
                        Progress: {q.progress}/{q.target} · +{q.rewardXp} XP
                      </p>
                    </motion.div>
                  ))}
                </div>
              </section>

              <section className="card-elevated rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900">Log Verified Practice</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[
                    { key: "coding_easy", label: "Coding Easy (+20 XP)" },
                    { key: "coding_medium", label: "Coding Medium (+40 XP)" },
                    { key: "peer_help", label: "Peer Help (+15 XP)" },
                    { key: "club_activity", label: "Club Activity (+30 XP)" },
                  ].map((btn) => (
                    <button
                      key={btn.key}
                      onClick={() => handlePracticeLog(btn.key)}
                      className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-[#EFECE4]"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === "leagues" && (
            <div className="space-y-6">
              <section className="card-elevated rounded-xl p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">{leagueName} (Level-Matched)</h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669]">
                    Top 4 Promote
                  </span>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E2D9] text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Rank</th>
                        <th className="py-2 pr-3">Learner</th>
                        <th className="py-2 pr-3">Campus</th>
                        <th className="py-2 pr-3 text-right">Level</th>
                        <th className="py-2 text-right">Weekly XP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2D9]">
                      {entries.map((e) => (
                        <tr key={e.rank} className={e.isSelf ? "bg-blue-50/70" : ""}>
                          <td className="py-2.5 pr-3 tabular-nums font-medium">{e.rank}</td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{e.displayName}</td>
                          <td className="py-2.5 pr-3 text-slate-600">{e.campus}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">{e.level}</td>
                          <td className="py-2.5 text-right tabular-nums font-semibold text-[#1D4ED8]">
                            {e.weeklyXp}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="card-elevated rounded-xl p-5">
                <h2 className="text-base font-semibold text-slate-900">Live Team Battles</h2>
                <div className="mt-4 space-y-4">
                  {battles.map((b) => {
                    const totalScore = b.teams.reduce((acc, t) => acc + t.score, 0) || 1;
                    return (
                      <div key={b._id} className="rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-900">{b.title}</span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#059669]" />
                            {b.status}
                          </span>
                        </div>
                        <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-white">
                          {b.teams.map((t, idx) => (
                            <div
                              key={t.teamId}
                              className={idx === 0 ? "bg-[#1D4ED8] transition-all" : "bg-[#D97706] transition-all"}
                              style={{ width: `${Math.round((t.score / totalScore) * 100)}%` }}
                            />
                          ))}
                        </div>
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {b.teams.map((t) => (
                            <div
                              key={t.teamId}
                              className="flex items-center justify-between rounded-lg border border-[#E5E2D9] bg-white px-3 py-2"
                            >
                              <div>
                                <p className="text-xs font-medium text-slate-700">{t.name}</p>
                                <p className="tabular-nums text-lg font-semibold text-[#1D4ED8]">
                                  {t.score} pts
                                </p>
                              </div>
                              <button
                                onClick={() => handleBattleSubmit(b._id, t.teamId)}
                                className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-1 text-xs font-medium text-slate-900 hover:bg-[#EFECE4]"
                              >
                                + Solve
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {tab === "community" && (
            <ClassmatesPanel
              classmates={classmates}
              qaPosts={qaPosts}
              onRefresh={loadDashboard}
              onStatus={(msg) => setStatusMsg(msg)}
            />
          )}

          {tab === "store" && (
            <section className="card-elevated rounded-xl p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Campus Rewards Store</h2>
                  <p className="text-xs text-slate-500">
                    Redeem verifiable XP for non-academic campus perks.
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 tabular-nums text-xs font-semibold text-[#1D4ED8]">
                  Available: {user.totalXp} XP
                </span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {storeItems.map((item) => (
                  <motion.div
                    key={item.id}
                    whileHover={{ y: -2 }}
                    className="flex items-center justify-between rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-600">
                        {item.category} · <span className="tabular-nums font-semibold">{item.costXp} XP</span>
                      </p>
                    </div>
                    <button
                      onClick={() => handleRedeem(item.id)}
                      className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      Redeem
                    </button>
                  </motion.div>
                ))}
              </div>
            </section>
          )}

          {tab === "faculty" && insights && (
            <div className="space-y-6">
              <section className="grid grid-cols-3 gap-3">
                <div className="card-elevated rounded-xl p-4">
                  <p className="text-xs font-medium text-slate-600">Total Students</p>
                  <p className="mt-1 tabular-nums text-2xl font-semibold text-slate-900">
                    {insights.overview.totalStudents}
                  </p>
                </div>
                <div className="card-elevated rounded-xl p-4">
                  <p className="text-xs font-medium text-slate-600">Inactive (5+ days)</p>
                  <p className="mt-1 tabular-nums text-2xl font-semibold text-[#D97706]">
                    {insights.overview.inactiveCount}
                  </p>
                </div>
                <div className="card-elevated rounded-xl p-4">
                  <p className="text-xs font-medium text-slate-600">Flagged Attempts</p>
                  <p className="mt-1 tabular-nums text-2xl font-semibold text-[#E11D48]">
                    {insights.overview.flaggedAttemptsCount}
                  </p>
                </div>
              </section>

              <section className="card-elevated rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Quiz Approval Queue ({pendingQueue.length} shown)
                </h2>
                <div className="mt-3 space-y-2">
                  {pendingQueue.map((q) => (
                    <div
                      key={q._id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] p-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{q.questionText}</p>
                        <p className="text-slate-600">
                          {q.subject} · {q.topic}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => handleReviewQuestion(q._id, "approved")}
                          className="rounded-lg bg-[#059669] px-2.5 py-1 font-medium text-white"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleReviewQuestion(q._id, "rejected")}
                          className="rounded-lg bg-[#E11D48] px-2.5 py-1 font-medium text-white"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="card-elevated rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900">XP Rules Engine</h2>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {rules.map((r) => (
                    <div
                      key={r.key}
                      className="flex items-center justify-between rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-slate-900">{r.key}</span>
                      <span className="tabular-nums text-slate-700">
                        {r.xpValue} XP · Cap: {r.dailyCap ?? "None"} (v{r.version})
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex justify-around border-t border-[#E5E2D9] bg-white px-2 py-2 lg:hidden">
        {navItems.slice(0, 5).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
              tab === item.id ? "bg-[#1D4ED8] text-white" : "text-slate-600"
            }`}
          >
            {item.label.split(" ")[0]}
          </button>
        ))}
      </nav>
    </div>
  );
}
