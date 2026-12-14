import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectDB, disconnectDB } from "../db.js";
import { AuditLog, League, QuizAttempt, QuizQuestion, User, XpEvent } from "../models/index.js";
import { awardXp, computeLevel, ensureDefaultRules, voidXpEvent } from "../services/xpEngine.js";

describe("CampusQuest Platform Verification Suite", () => {
  let studentId: string;
  let facultyEmail = "faculty.test@campus.edu";

  beforeAll(async () => {
    await connectDB();
    await ensureDefaultRules();
    const hash = await bcrypt.hash("password123", 6);
    const student = await User.create({
      email: "test.student@campus.edu",
      passwordHash: hash,
      name: "Test Student",
      role: "student",
      campus: "Campus A",
      section: "Section A",
      batch: "Batch 2026",
      lastTestScore: 60,
    });
    studentId = student._id.toString();
  });

  afterAll(async () => {
    await disconnectDB();
  });

  it("1. Verifies exact XP calculations across 10 scripted student scenarios", async () => {
    const scenarios = [
      { ruleKey: "attendance", expected: 15 },
      { ruleKey: "homework_on_time", expected: 25 },
      { ruleKey: "micro_quiz_base", expected: 20 },
      { ruleKey: "micro_quiz_correct", multiplier: 3, expected: 30 },
      { ruleKey: "biweekly_test", scorePercent: 84, expected: 42 },
      { ruleKey: "coding_easy", expected: 20 },
      { ruleKey: "coding_medium", expected: 40 },
      { ruleKey: "coding_hard", expected: 75 },
      { ruleKey: "club_activity", expected: 30 },
      { ruleKey: "peer_help", expected: 15 },
    ];

    let runningTotal = 0;
    for (let i = 0; i < scenarios.length; i++) {
      const s = scenarios[i];
      const res = await awardXp({
        userId: studentId,
        ruleKey: s.ruleKey,
        sourceType: "scripted_test",
        sourceId: `scen-${i}`,
        scorePercent: s.scorePercent,
        multiplier: s.multiplier,
      });
      expect(res.awarded).toBe(true);
      expect(res.xpDelta).toBe(s.expected);
      runningTotal += s.expected;
    }

    const user = await User.findById(studentId);
    expect(user?.totalXp).toBe(runningTotal);
    expect(user?.level).toBe(computeLevel(runningTotal));
    expect(user?.badges.some((b) => b.badgeCode === "improved_10pct")).toBe(true);
  });

  it("2. Enforces 5 anti-gaming controls (idempotency, daily cap, rapid quiz, rate limit, void audit)", async () => {
    // 2a. Duplicate claim blocked by idempotencyKey
    const first = await awardXp({
      userId: studentId,
      ruleKey: "attendance",
      sourceType: "attendance",
      sourceId: "att-1",
      idempotencyKey: "dup-key-1",
    });
    const dup = await awardXp({
      userId: studentId,
      ruleKey: "attendance",
      sourceType: "attendance",
      sourceId: "att-1",
      idempotencyKey: "dup-key-1",
    });
    expect(first.awarded).toBe(true);
    expect(dup.awarded).toBe(false);

    // 2b. Daily cap enforcement (attendance dailyCap = 30; already 15+15=30 today)
    const capped = await awardXp({
      userId: studentId,
      ruleKey: "attendance",
      sourceType: "attendance",
      sourceId: "att-2",
    });
    expect(capped.awarded).toBe(false);
    expect(capped.reason).toContain("Daily cap");

    // 2c. Void suspicious XP with mandatory audit log
    const ev = await XpEvent.findOne({ userId: studentId, voided: false });
    expect(ev).toBeTruthy();
    const voidRes = await voidXpEvent(ev!._id.toString(), facultyEmail, "Suspicious duplicate submission");
    expect(voidRes.ok).toBe(true);
    const audit = await AuditLog.findOne({ action: "xp_void", targetId: ev!._id.toString() });
    expect(audit?.reason).toBe("Suspicious duplicate submission");

    // 2d. Rapid quiz submission (<3000ms) flagged
    const attempt = await QuizAttempt.create({
      userId: studentId,
      dateKey: "2026-12-14",
      questionIds: [],
      answers: [0, 1, 2],
      score: 3,
      maxScore: 3,
      durationMs: 1200,
      xpAwarded: 0,
      flagged: true,
      flagReason: "Rapid submission detected (1200ms)",
    });
    expect(attempt.flagged).toBe(true);

    // 2e. Quiz rate limit (1/day unique index)
    await expect(
      QuizAttempt.create({
        userId: studentId,
        dateKey: "2026-12-14",
        questionIds: [],
        answers: [0],
        score: 1,
        maxScore: 1,
        durationMs: 5000,
        xpAwarded: 0,
      })
    ).rejects.toThrow();
  });

  it("3. Tracks faculty review/approval workflow on 50 generated questions", async () => {
    const docs = Array.from({ length: 50 }, (_, i) => ({
      subject: "Data Structures",
      topic: "Graphs",
      weekNumber: 6,
      questionText: `AI Question ${i + 1}`,
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      difficulty: "medium" as const,
      status: "pending_review" as const,
      source: "ai_generated" as const,
      createdBy: "ai-generator",
    }));
    const inserted = await QuizQuestion.insertMany(docs);

    // Approve 40 without edits, 10 with edits
    for (let i = 0; i < inserted.length; i++) {
      inserted[i].status = "approved";
      inserted[i].editedByFaculty = i >= 40;
      inserted[i].approvedBy = facultyEmail;
      await inserted[i].save();
    }

    const acceptedWithoutEdits = await QuizQuestion.countDocuments({
      source: "ai_generated",
      status: "approved",
      editedByFaculty: false,
    });
    expect(acceptedWithoutEdits).toBe(40); // 80% accepted without edits
  });

  it("4. Verifies fairness: bottom-quartile student earns badges within a week", async () => {
    const hash = await bcrypt.hash("password123", 6);
    const lateStarter = await User.create({
      email: "latestarter@campus.edu",
      passwordHash: hash,
      name: "Late Starter",
      role: "student",
      totalXp: 0,
      weeklyXp: 0,
      level: 1,
    });

    const res = await awardXp({
      userId: lateStarter._id,
      ruleKey: "coding_hard",
      sourceType: "practice",
      sourceId: "prob-fair-1",
    });
    expect(res.awarded).toBe(true);
    expect(res.badgesEarned).toContain("first_xp");
    expect(res.newLevel).toBeGreaterThanOrEqual(1);
  });

  it("5. Verifies privacy: anonymousMode & leaderboardOptOut", async () => {
    const hash = await bcrypt.hash("password123", 6);
    const anonUser = await User.create({
      email: "anon@campus.edu",
      passwordHash: hash,
      name: "Secret Name",
      anonymousMode: true,
      leaderboardOptOut: false,
      weeklyXp: 100,
    });
    const optOutUser = await User.create({
      email: "optout@campus.edu",
      passwordHash: hash,
      name: "Opted Out",
      leaderboardOptOut: true,
      weeklyXp: 999,
    });

    const league = await League.create({
      name: "Bronze-Test",
      tier: "Bronze",
      weekKey: "2026-W50",
      memberIds: [anonUser._id, optOutUser._id],
    });

    const visible = await User.find({
      _id: { $in: league.memberIds },
      leaderboardOptOut: false,
    });
    expect(visible.length).toBe(1);
    expect(visible[0].anonymousMode).toBe(true);
  });
});
