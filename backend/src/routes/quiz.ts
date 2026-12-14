import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AuditLog, QuizAttempt, QuizQuestion } from "../models/index.js";
import { awardXp } from "../services/xpEngine.js";

const router = Router();

router.get("/daily", requireAuth, async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const existingAttempt = await QuizAttempt.findOne({ userId: req.user!.userId, dateKey: today });
  const questions = await QuizQuestion.find({ status: "approved" }).limit(4).select("-correctIndex");
  res.json({
    dateKey: today,
    alreadyCompleted: Boolean(existingAttempt),
    attempt: existingAttempt,
    questions,
  });
});

router.post("/submit", requireAuth, async (req, res) => {
  const { questionIds, answers, durationMs } = req.body as {
    questionIds: string[];
    answers: number[];
    durationMs: number;
  };
  const today = new Date().toISOString().slice(0, 10);

  const existing = await QuizAttempt.findOne({ userId: req.user!.userId, dateKey: today });
  if (existing) {
    res.status(409).json({ error: "Daily micro-quiz already completed today (rate limit: 1/day)" });
    return;
  }

  if (!Array.isArray(questionIds) || !Array.isArray(answers) || questionIds.length === 0) {
    res.status(400).json({ error: "questionIds and answers are required" });
    return;
  }

  const questions = await QuizQuestion.find({ _id: { $in: questionIds }, status: "approved" });
  const qMap = new Map(questions.map((q) => [q._id.toString(), q]));

  let score = 0;
  for (let i = 0; i < questionIds.length; i++) {
    const q = qMap.get(questionIds[i]);
    if (!q) continue;
    q.totalAttempts += 1;
    if (answers[i] === q.correctIndex) {
      score += 1;
    } else {
      q.wrongAttempts += 1;
    }
    await q.save();
  }

  // Anti-gaming: rapid submission (< 3000ms for >= 3 questions)
  let flagged = false;
  let flagReason: string | undefined;
  if (typeof durationMs === "number" && durationMs < 3000 && questionIds.length >= 3) {
    flagged = true;
    flagReason = `Rapid submission detected (${durationMs}ms)`;
    await AuditLog.create({
      action: "anomaly_flag",
      actorId: "anti-gaming-engine",
      targetUserId: req.user!.userId as never,
      reason: flagReason,
      details: { durationMs, questionCount: questionIds.length },
    });
  }

  let totalXpAwarded = 0;
  if (!flagged) {
    const baseRes = await awardXp({
      userId: req.user!.userId,
      ruleKey: "micro_quiz_base",
      sourceType: "micro_quiz",
      sourceId: today,
      idempotencyKey: `quiz-base-${req.user!.userId}-${today}`,
    });
    totalXpAwarded += baseRes.xpDelta;

    if (score > 0) {
      const bonusRes = await awardXp({
        userId: req.user!.userId,
        ruleKey: "micro_quiz_correct",
        sourceType: "micro_quiz_bonus",
        sourceId: today,
        idempotencyKey: `quiz-bonus-${req.user!.userId}-${today}`,
        multiplier: score,
      });
      totalXpAwarded += bonusRes.xpDelta;
    }
  }

  const attempt = await QuizAttempt.create({
    userId: req.user!.userId,
    dateKey: today,
    questionIds,
    answers,
    score,
    maxScore: questionIds.length,
    durationMs: durationMs ?? 0,
    xpAwarded: totalXpAwarded,
    flagged,
    flagReason,
  });

  res.status(201).json({
    attempt,
    score,
    maxScore: questionIds.length,
    xpAwarded: totalXpAwarded,
    flagged,
    flagReason,
  });
});

router.get("/queue", requireAuth, requireRole("faculty", "admin"), async (_req, res) => {
  const pending = await QuizQuestion.find({ status: "pending_review" }).sort({ createdAt: -1 }).limit(100);
  res.json({ questions: pending });
});

router.post("/queue/:id/review", requireAuth, requireRole("faculty", "admin"), async (req, res) => {
  const { decision, questionText, options, correctIndex } = req.body as {
    decision: "approved" | "rejected";
    questionText?: string;
    options?: string[];
    correctIndex?: number;
  };
  const q = await QuizQuestion.findById(req.params.id);
  if (!q) {
    res.status(404).json({ error: "Question not found" });
    return;
  }
  let edited = false;
  if (questionText && questionText !== q.questionText) {
    q.questionText = questionText;
    edited = true;
  }
  if (Array.isArray(options) && options.length >= 2) {
    q.options = options;
    edited = true;
  }
  if (typeof correctIndex === "number") {
    q.correctIndex = correctIndex;
    edited = true;
  }
  q.editedByFaculty = edited;
  q.status = decision;
  q.approvedBy = req.user!.email;
  await q.save();

  await AuditLog.create({
    action: "quiz_approval",
    actorId: req.user!.email,
    targetId: q._id.toString(),
    reason: `Question ${decision}${edited ? " (with edits)" : " (accepted as-is)"}`,
    details: { edited, subject: q.subject, topic: q.topic },
  });

  res.json({ question: q });
});

router.post("/study-buddy", requireAuth, async (req, res) => {
  const { topic, questionText, language } = req.body as {
    topic?: string;
    questionText?: string;
    language?: "en" | "hi" | "hinglish";
  };
  const lang = language || "en";
  const t = topic || "Core Concepts";

  let explanation = `Conceptual hint for ${t}: Break the problem into base cases and invariants. Focus on time/space trade-offs rather than memorizing the final option.`;
  if (lang === "hinglish") {
    explanation = `${t} ke liye concept samjho: Pehle base case aur constraints dekho, phir time complexity compare karo. Direct answer ratne ke bajay logic step-by-step trace karo.`;
  } else if (lang === "hi") {
    explanation = `${t} के लिए मुख्य सिद्धांत: पहले आधार स्थिति (base case) और समय जटिलता (time complexity) को समझें, फिर चरण-दर-चरण हल की जाँच करें।`;
  }

  res.json({
    topic: t,
    language: lang,
    explanation,
    note: questionText ? "Hint generated without revealing upcoming answers." : undefined,
  });
});

export default router;
