import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { signToken } from "../middleware/auth.js";
import { User } from "../models/index.js";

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
    lastActiveDate: u.lastActiveDate,
    anonymousMode: u.anonymousMode,
    leaderboardOptOut: u.leaderboardOptOut,
    badges: u.badges,
  };
}

export default router;
