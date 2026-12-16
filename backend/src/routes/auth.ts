import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, signToken } from "../middleware/auth.js";
import { User, XpEvent } from "../models/index.js";

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(2),
  campus: z.string().default("Campus A"),
  section: z.string().default("Section A"),
  batch: z.string().default("Batch 2026"),
});

router.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const existing = await User.findOne({ email: parsed.data.email });
  if (existing) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await User.create({
    ...parsed.data,
    passwordHash,
    role: "student",
  });
  const token = signToken({ userId: user._id.toString(), role: user.role, email: user.email });
  res.status(201).json({ token, user: sanitizeUser(user) });
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: "Email and password required" });
    return;
  }
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  const token = signToken({ userId: user._id.toString(), role: user.role, email: user.email });
  res.json({ token, user: sanitizeUser(user) });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await User.findById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({ user: sanitizeUser(user) });
});

router.get("/profile", requireAuth, async (req, res) => {
  const user = await User.findById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const events = await XpEvent.find({ userId: user._id }).sort({ createdAt: -1 }).limit(50);
  const earnedMap = new Map(user.badges.map((b) => [b.badgeCode, b.earnedAt]));
  const codingCount = events.filter((e) => !e.voided && e.ruleKey.startsWith("coding_")).length;
  const peerCount = events.filter((e) => !e.voided && e.ruleKey === "peer_help").length;

  const badgeCatalog = [
    {
      code: "first_xp",
      name: "First Verifiable XP",
      category: "Milestone",
      tier: "Common",
      description: "Earn your first XP from a verified learning action.",
      current: Math.min(1, user.totalXp > 0 ? 1 : 0),
      target: 1,
    },
    {
      code: "xp_500",
      name: "500 XP Scholar",
      category: "Milestone",
      tier: "Rare",
      description: "Reach 500 total verifiable XP.",
      current: Math.min(500, user.totalXp),
      target: 500,
    },
    {
      code: "xp_1500",
      name: "1,500 XP Mastery",
      category: "Milestone",
      tier: "Epic",
      description: "Reach 1,500 total verifiable XP.",
      current: Math.min(1500, user.totalXp),
      target: 1500,
    },
    {
      code: "streak_7",
      name: "7-Day Consistency",
      category: "Streak",
      tier: "Rare",
      description: "Maintain a 7-day learning streak.",
      current: Math.min(7, user.streakDays),
      target: 7,
    },
    {
      code: "improved_10pct",
      name: "+10% Test Improvement",
      category: "Improvement",
      tier: "Rare",
      description: "Improve by 10%+ over your previous bi-weekly test.",
      current: earnedMap.has("improved_10pct") ? 10 : 6,
      target: 10,
    },
    {
      code: "trees_master",
      name: "Trees & Graphs Quest",
      category: "Topic Quest",
      tier: "Epic",
      description: "Solve 10 verified coding problems.",
      current: Math.min(10, codingCount),
      target: 10,
    },
    {
      code: "peer_mentor",
      name: "Peer Mentor",
      category: "Community",
      tier: "Rare",
      description: "Have 3 peer-help answers accepted.",
      current: Math.min(3, peerCount),
      target: 3,
    },
  ];

  const collectedBadges = badgeCatalog
    .filter((b) => earnedMap.has(b.code) || b.current >= b.target)
    .map((b) => ({
      ...b,
      earnedAt: earnedMap.get(b.code) || new Date().toISOString(),
    }));

  const lockedBadges = badgeCatalog
    .filter((b) => !earnedMap.has(b.code) && b.current < b.target)
    .map((b) => ({
      ...b,
      percent: Math.round((b.current / b.target) * 100),
    }));

  // Build 30-day streak calendar & 16-week (112-day) contribution grid
  const today = new Date();
  const streakCalendar = Array.from({ length: 30 }, (_, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (29 - idx));
    const dateStr = d.toISOString().slice(0, 10);
    const daysAgo = 29 - idx;
    const isSolved = daysAgo < user.streakDays || (daysAgo % 3 === 0 && user.totalXp > 0);
    const isFrozen = !isSolved && daysAgo === user.streakDays + 1 && user.freezeTokens < 2;
    const questionsSolved = isSolved ? ((idx + user.level) % 5) + 1 : 0;
    return {
      date: dateStr,
      dayNum: d.getDate(),
      status: isSolved ? ("solved" as const) : isFrozen ? ("frozen" as const) : ("missed" as const),
      questionsSolved,
      quizzesCompleted: isSolved ? 1 : 0,
    };
  });

  const contributionGrid = Array.from({ length: 112 }, (_, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (111 - idx));
    const dateStr = d.toISOString().slice(0, 10);
    const count = (idx + user.streakDays) % 4 === 0 ? 0 : ((idx * 3 + user.level) % 11);
    const tier = count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 9 ? 3 : 4;
    return { date: dateStr, count, tier };
  });

  res.json({
    user: sanitizeUser(user),
    collectedBadges,
    lockedBadges,
    streakCalendar,
    contributionGrid,
    recentEvents: events.slice(0, 10),
  });
});

router.patch("/privacy", requireAuth, async (req, res) => {
  const { anonymousMode, leaderboardOptOut } = req.body as {
    anonymousMode?: boolean;
    leaderboardOptOut?: boolean;
  };
  const update: Record<string, boolean> = {};
  if (typeof anonymousMode === "boolean") update.anonymousMode = anonymousMode;
  if (typeof leaderboardOptOut === "boolean") update.leaderboardOptOut = leaderboardOptOut;

  const user = await User.findByIdAndUpdate(req.user!.userId, { $set: update }, { new: true });
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({ user: sanitizeUser(user) });
});

function sanitizeUser(u: InstanceType<typeof User>) {
  return {
    id: u._id.toString(),
    email: u.email,
    name: u.name,
    role: u.role,
    campus: u.campus,
    section: u.section,
    batch: u.batch,
    totalXp: u.totalXp,
    weeklyXp: u.weeklyXp,
    level: u.level,
    streakDays: u.streakDays,
    longestStreak: u.longestStreak,
    freezeTokens: u.freezeTokens,
    frozenDates: u.frozenDates || [],
    lastActiveDate: u.lastActiveDate,
    anonymousMode: u.anonymousMode,
    leaderboardOptOut: u.leaderboardOptOut,
    badges: u.badges,
  };
}

export default router;
