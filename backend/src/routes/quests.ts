import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { XpEvent } from "../models/index.js";
import { awardXp } from "../services/xpEngine.js";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const events = await XpEvent.find({ userId: req.user!.userId, voided: false });
  const codingCount = events.filter((e) => e.ruleKey.startsWith("coding_")).length;
  const quizCount = events.filter((e) => e.ruleKey === "micro_quiz_base").length;
  const peerCount = events.filter((e) => e.ruleKey === "peer_help").length;

  const quests = [
    {
      id: "quest-trees",
      title: "Data Structures Topic Quest",
      description: "Solve 3 verified coding problems in Trees & Graphs.",
      progress: Math.min(3, codingCount),
      target: 3,
      rewardXp: 50,
    },
    {
      id: "quest-quiz",
      title: "Daily Micro-Quiz Explorer",
      description: "Complete 3 daily micro-quizzes this week.",
      progress: Math.min(3, quizCount),
      target: 3,
      rewardXp: 40,
    },
    {
      id: "quest-peer",
      title: "Community Mentor",
      description: "Have 2 peer-help answers accepted on the discussion board.",
      progress: Math.min(2, peerCount),
      target: 2,
      rewardXp: 30,
    },
  ];

  res.json({ quests });
});

router.post("/practice", requireAuth, async (req, res) => {
  const { ruleKey, sourceId, scorePercent } = req.body as {
    ruleKey: string;
    sourceId?: string;
    scorePercent?: number;
  };
  const result = await awardXp({
    userId: req.user!.userId,
    ruleKey,
    sourceType: "verified_practice",
    sourceId: sourceId || `prac-${Date.now()}`,
    scorePercent,
  });
  res.status(result.awarded ? 200 : 400).json(result);
});

export default router;
