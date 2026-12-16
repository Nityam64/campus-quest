import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AuditLog, User, XpEvent, XpRule } from "../models/index.js";
import { awardXp, voidXpEvent } from "../services/xpEngine.js";

const router = Router();

router.get("/rules", requireAuth, async (_req, res) => {
  const rules = await XpRule.find().sort({ key: 1 });
  res.json({ rules });
});

router.put("/rules/:key", requireAuth, requireRole("admin", "faculty"), async (req, res) => {
  const { xpValue, dailyCap, perItemCap, formula, active } = req.body as {
    xpValue?: number;
    dailyCap?: number | null;
    perItemCap?: number | null;
    formula?: string | null;
    active?: boolean;
  };
  const rule = await XpRule.findOne({ key: req.params.key });
  if (!rule) {
    res.status(404).json({ error: "Rule not found" });
    return;
  }
  if (typeof xpValue === "number") rule.xpValue = xpValue;
  if (dailyCap !== undefined) rule.dailyCap = dailyCap;
  if (perItemCap !== undefined) rule.perItemCap = perItemCap;
  if (formula !== undefined) rule.formula = formula;
  if (typeof active === "boolean") rule.active = active;
  rule.version += 1;
  rule.updatedBy = req.user!.email;
  await rule.save();

  await AuditLog.create({
    action: "rule_update",
    actorId: req.user!.email,
    targetId: rule.key,
    reason: "Admin rule configuration update",
    details: { version: rule.version, xpValue: rule.xpValue, dailyCap: rule.dailyCap },
  });

  res.json({ rule });
});

router.get("/ledger", requireAuth, async (req, res) => {
  const userId = (req.query.userId as string) || req.user!.userId;
  if (userId !== req.user!.userId && req.user!.role === "student") {
    res.status(403).json({ error: "Cannot view another student's ledger" });
    return;
  }
  const events = await XpEvent.find({ userId }).sort({ createdAt: -1 }).limit(100);
  res.json({ events });
});

router.post("/award", requireAuth, async (req, res) => {
  const { ruleKey, sourceType, sourceId, idempotencyKey, scorePercent, multiplier, metadata, targetUserId } =
    req.body as {
      ruleKey: string;
      sourceType: string;
      sourceId: string;
      idempotencyKey?: string;
      scorePercent?: number;
      multiplier?: number;
      metadata?: Record<string, unknown>;
      targetUserId?: string;
    };

  const userId =
    targetUserId && (req.user!.role === "faculty" || req.user!.role === "admin")
      ? targetUserId
      : req.user!.userId;

  const result = await awardXp({
    userId,
    ruleKey,
    sourceType: sourceType || "manual",
    sourceId: sourceId || `src-${Date.now()}`,
    idempotencyKey,
    scorePercent,
    multiplier,
    metadata,
  });

  res.status(result.awarded ? 200 : 400).json(result);
});

router.post("/void/:eventId", requireAuth, requireRole("faculty", "admin"), async (req, res) => {
  const { reason } = req.body as { reason?: string };
  if (!reason || reason.trim().length < 3) {
    res.status(400).json({ error: "A mandatory void reason (min 3 chars) is required" });
    return;
  }
  const result = await voidXpEvent(req.params.eventId, req.user!.email, reason.trim());
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
});

router.post("/streak/checkin", requireAuth, async (req, res) => {
  const user = await User.findById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (user.lastActiveDate === today) {
    res.json({ streakDays: user.streakDays, freezeTokens: user.freezeTokens, alreadyCheckedIn: true });
    return;
  }

  let usedFreeze = false;
  if (user.lastActiveDate) {
    const last = new Date(user.lastActiveDate);
    const now = new Date(today);
    const diffDays = Math.round((now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      user.streakDays += 1;
    } else if (diffDays === 2 && user.freezeTokens > 0) {
      user.freezeTokens -= 1;
      user.streakDays += 1;
      usedFreeze = true;
    } else {
      user.streakDays = 1;
    }
  } else {
    user.streakDays = 1;
  }

  user.longestStreak = Math.max(user.longestStreak, user.streakDays);
  user.lastActiveDate = today;

  let milestoneAwarded = false;
  if (user.streakDays > 0 && user.streakDays % 7 === 0) {
    const res7 = await awardXp({
      userId: user._id,
      ruleKey: "streak_7_day",
      sourceType: "streak",
      sourceId: `streak-${today}`,
      idempotencyKey: `streak7-${user._id.toString()}-${today}`,
    });
    milestoneAwarded = res7.awarded;
  }

  await user.save();
  res.json({
    streakDays: user.streakDays,
    longestStreak: user.longestStreak,
    freezeTokens: user.freezeTokens,
    usedFreeze,
    milestoneAwarded,
  });
});

router.post("/streak/freeze", requireAuth, async (req, res) => {
  const user = await User.findById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  if (user.frozenDates?.includes(today)) {
    res.status(409).json({ error: "Today is already frozen" });
    return;
  }

  if (user.freezeTokens <= 0) {
    res.status(400).json({ error: "No freeze tokens remaining" });
    return;
  }

  user.freezeTokens -= 1;
  user.frozenDates = [...(user.frozenDates || []), today];
  user.lastActiveDate = today;
  await user.save();

  await AuditLog.create({
    action: "rule_update",
    actorId: user.email,
    targetUserId: user._id,
    targetId: today,
    reason: `Streak freeze applied for ${today} (remaining: ${user.freezeTokens})`,
    details: { date: today, remainingFreezeTokens: user.freezeTokens },
  });

  res.json({
    ok: true,
    freezeTokens: user.freezeTokens,
    frozenDates: user.frozenDates,
    streakDays: user.streakDays,
  });
});

router.post("/streak/freeze/reset", requireAuth, async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    res.status(403).json({ error: "Dev reset endpoint disabled in production" });
    return;
  }
  const user = await User.findById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  user.frozenDates = (user.frozenDates || []).filter((d) => d !== today);
  user.freezeTokens = Math.max(2, user.freezeTokens);
  await user.save();

  res.json({
    ok: true,
    freezeTokens: user.freezeTokens,
    frozenDates: user.frozenDates,
  });
});

export default router;
