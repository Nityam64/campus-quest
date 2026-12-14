import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AuditLog, QuizAttempt, QuizQuestion, User } from "../models/index.js";

const router = Router();

router.get("/insights", requireAuth, requireRole("faculty", "admin"), async (_req, res) => {
  const totalStudents = await User.countDocuments({ role: "student" });
  const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const inactiveStudents = await User.find({
    role: "student",
    $or: [{ lastActiveDate: null }, { lastActiveDate: { $lt: fiveDaysAgo } }],
  })
    .select("name email campus section lastActiveDate totalXp")
    .limit(50);

  const questions = await QuizQuestion.find({ totalAttempts: { $gt: 0 } });
  const topicStats = new Map<string, { attempts: number; wrong: number }>();
  for (const q of questions) {
    const curr = topicStats.get(q.topic) || { attempts: 0, wrong: 0 };
    curr.attempts += q.totalAttempts;
    curr.wrong += q.wrongAttempts;
    topicStats.set(q.topic, curr);
  }

  const highErrorTopics = Array.from(topicStats.entries())
    .map(([topic, s]) => ({
      topic,
      attempts: s.attempts,
      errorRate: s.attempts > 0 ? Math.round((s.wrong / s.attempts) * 100) : 0,
    }))
    .sort((a, b) => b.errorRate - a.errorRate);

  const flaggedAttempts = await QuizAttempt.find({ flagged: true }).sort({ createdAt: -1 }).limit(20);
  const auditLogs = await AuditLog.find().sort({ createdAt: -1 }).limit(30);

  res.json({
    overview: {
      totalStudents,
      inactiveCount: inactiveStudents.length,
      flaggedAttemptsCount: flaggedAttempts.length,
    },
    inactiveStudents,
    highErrorTopics,
    flaggedAttempts,
    auditLogs,
  });
});

export default router;
