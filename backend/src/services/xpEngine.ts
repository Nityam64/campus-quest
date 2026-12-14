import mongoose from "mongoose";
import { AuditLog, User, XpEvent, XpRule, type IXpRule } from "../models/index.js";
import { broadcastEvent } from "./sse.js";

export const DEFAULT_XP_RULES: Array<Partial<IXpRule>> = [
  { key: "attendance", label: "Class Attendance", xpValue: 15, dailyCap: 30, perItemCap: 15 },
  { key: "homework_on_time", label: "Homework Submitted On Time", xpValue: 25, dailyCap: 75, perItemCap: 25 },
  { key: "micro_quiz_base", label: "Daily Micro-Quiz Completion", xpValue: 20, dailyCap: 20, perItemCap: 20 },
  { key: "micro_quiz_correct", label: "Micro-Quiz Correct Answer", xpValue: 10, dailyCap: 50, perItemCap: 50 },
  { key: "biweekly_test", label: "Bi-Weekly Test Score", xpValue: 0, dailyCap: 100, perItemCap: 100, formula: "scorePercent / 2" },
  { key: "coding_easy", label: "Coding Problem (Easy)", xpValue: 20, dailyCap: 60, perItemCap: 20 },
  { key: "coding_medium", label: "Coding Problem (Medium)", xpValue: 40, dailyCap: 120, perItemCap: 40 },
  { key: "coding_hard", label: "Coding Problem (Hard)", xpValue: 75, dailyCap: 150, perItemCap: 75 },
  { key: "club_activity", label: "Club Activity Participation", xpValue: 30, dailyCap: 60, perItemCap: 30 },
  { key: "streak_7_day", label: "7-Day Streak Milestone", xpValue: 50, dailyCap: 50, perItemCap: 50 },
  { key: "peer_help", label: "Peer Help (Accepted Answer)", xpValue: 15, dailyCap: 45, perItemCap: 15 },
];

export function computeLevel(totalXp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, totalXp) / 100)) + 1;
}

export async function ensureDefaultRules(): Promise<void> {
  for (const rule of DEFAULT_XP_RULES) {
    await XpRule.updateOne(
      { key: rule.key },
      { $setOnInsert: { ...rule, version: 1, active: true, updatedBy: "system" } },
      { upsert: true }
    );
  }
}

export interface AwardXpInput {
  userId: string | mongoose.Types.ObjectId;
  ruleKey: string;
  sourceType: string;
  sourceId: string;
  idempotencyKey?: string;
  scorePercent?: number;
  multiplier?: number;
  metadata?: Record<string, unknown>;
}

export interface AwardXpResult {
  awarded: boolean;
  xpDelta: number;
  reason?: string;
  eventId?: string;
  newTotalXp?: number;
  newLevel?: number;
  badgesEarned?: string[];
}

export async function awardXp(input: AwardXpInput): Promise<AwardXpResult> {
  const rule = await XpRule.findOne({ key: input.ruleKey, active: true });
  if (!rule) {
    return { awarded: false, xpDelta: 0, reason: `Rule '${input.ruleKey}' not found or inactive` };
  }

  if (input.idempotencyKey) {
    const existing = await XpEvent.findOne({ idempotencyKey: input.idempotencyKey });
    if (existing) {
      return { awarded: false, xpDelta: 0, reason: "Duplicate claim (idempotencyKey)" };
    }
  }

  let rawXp = rule.xpValue;
  if (rule.formula === "scorePercent / 2" && typeof input.scorePercent === "number") {
    rawXp = Math.round(Math.max(0, Math.min(100, input.scorePercent)) / 2);
  } else if (typeof input.multiplier === "number" && input.multiplier > 0) {
    rawXp = Math.round(rule.xpValue * input.multiplier);
  }

  if (rule.perItemCap !== null && rule.perItemCap !== undefined) {
    rawXp = Math.min(rawXp, rule.perItemCap);
  }

  if (rawXp <= 0) {
    return { awarded: false, xpDelta: 0, reason: "Computed XP is 0" };
  }

  const userObjectId = new mongoose.Types.ObjectId(input.userId);

  if (rule.dailyCap !== null && rule.dailyCap !== undefined) {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const todayEvents = await XpEvent.aggregate([
      {
        $match: {
          userId: userObjectId,
          ruleKey: input.ruleKey,
          voided: false,
          createdAt: { $gte: startOfDay },
        },
      },
      { $group: { _id: null, total: { $sum: "$xpDelta" } } },
    ]);
    const usedToday = todayEvents[0]?.total ?? 0;
    const remaining = Math.max(0, rule.dailyCap - usedToday);
    if (remaining <= 0) {
      return { awarded: false, xpDelta: 0, reason: `Daily cap (${rule.dailyCap} XP) reached` };
    }
    rawXp = Math.min(rawXp, remaining);
  }

  const event = await XpEvent.create({
    userId: userObjectId,
    ruleKey: rule.key,
    ruleVersion: rule.version,
    xpDelta: rawXp,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    idempotencyKey: input.idempotencyKey,
    metadata: input.metadata ?? {},
  });

  const user = await User.findByIdAndUpdate(
    userObjectId,
    { $inc: { totalXp: rawXp, weeklyXp: rawXp } },
    { new: true }
  );

  if (!user) {
    return { awarded: false, xpDelta: 0, reason: "User not found" };
  }

  const newLevel = computeLevel(user.totalXp);
  const badgesEarned: string[] = [];
  const existingCodes = new Set(user.badges.map((b) => b.badgeCode));

  if (!existingCodes.has("first_xp") && user.totalXp > 0) {
    badgesEarned.push("first_xp");
  }
  if (!existingCodes.has("xp_500") && user.totalXp >= 500) {
    badgesEarned.push("xp_500");
  }
  if (!existingCodes.has("xp_1500") && user.totalXp >= 1500) {
    badgesEarned.push("xp_1500");
  }
  if (
    input.ruleKey === "biweekly_test" &&
    typeof input.scorePercent === "number" &&
    user.lastTestScore !== null &&
    input.scorePercent - user.lastTestScore >= 10 &&
    !existingCodes.has("improved_10pct")
  ) {
    badgesEarned.push("improved_10pct");
  }

  const updateFields: Record<string, unknown> = { level: newLevel };
  if (input.ruleKey === "biweekly_test" && typeof input.scorePercent === "number") {
    updateFields.lastTestScore = input.scorePercent;
  }

  if (badgesEarned.length > 0 || newLevel !== user.level || updateFields.lastTestScore !== undefined) {
    await User.updateOne(
      { _id: userObjectId },
      {
        $set: updateFields,
        ...(badgesEarned.length > 0
          ? { $push: { badges: { $each: badgesEarned.map((code) => ({ badgeCode: code, earnedAt: new Date() })) } } }
          : {}),
      }
    );
  }

  broadcastEvent("xp_update", {
    userId: user._id.toString(),
    xpDelta: rawXp,
    totalXp: user.totalXp,
    weeklyXp: user.weeklyXp,
    level: newLevel,
  });

  return {
    awarded: true,
    xpDelta: rawXp,
    eventId: event._id.toString(),
    newTotalXp: user.totalXp,
    newLevel,
    badgesEarned,
  };
}

export async function voidXpEvent(
  eventId: string,
  actorId: string,
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  const event = await XpEvent.findById(eventId);
  if (!event) return { ok: false, error: "XP event not found" };
  if (event.voided) return { ok: false, error: "XP event already voided" };

  event.voided = true;
  event.voidReason = reason;
  event.voidedBy = actorId;
  event.voidedAt = new Date();
  await event.save();

  const user = await User.findById(event.userId);
  if (user) {
    user.totalXp = Math.max(0, user.totalXp - event.xpDelta);
    user.weeklyXp = Math.max(0, user.weeklyXp - event.xpDelta);
    user.level = computeLevel(user.totalXp);
    await user.save();
  }

  await AuditLog.create({
    action: "xp_void",
    actorId,
    targetUserId: event.userId,
    targetId: event._id.toString(),
    reason,
    details: { ruleKey: event.ruleKey, xpDelta: event.xpDelta },
  });

  return { ok: true };
}
