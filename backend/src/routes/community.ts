import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { User } from "../models/index.js";
import { awardXp } from "../services/xpEngine.js";

const router = Router();

interface QaPost {
  id: string;
  authorName: string;
  topic: string;
  question: string;
  answers: { id: string; authorId: string; authorName: string; text: string; accepted: boolean }[];
  createdAt: string;
}

const qaPosts: QaPost[] = [
  {
    id: "qa-1",
    authorName: "Student 4",
    topic: "Trees & Graphs",
    question: "Why does BFS guarantee the shortest path in an unweighted graph while DFS does not?",
    answers: [
      {
        id: "ans-1",
        authorId: "seed-2",
        authorName: "Student 2",
        text: "BFS explores nodes level-by-level in increasing order of edge distance from the source, so the first time it reaches a node is guaranteed to be via a minimum-edge path.",
        accepted: true,
      },
    ],
    createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
  },
  {
    id: "qa-2",
    authorName: "Student 7",
    topic: "Indexing & B-Trees",
    question: "When should we prefer a compound index { userId: 1, createdAt: -1 } over two single-field indexes?",
    answers: [],
    createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
  },
];

router.get("/classmates", requireAuth, async (req, res) => {
  const campus = req.query.campus as string | undefined;
  const search = (req.query.search as string | undefined)?.toLowerCase() || "";

  const filter: Record<string, unknown> = { role: "student", leaderboardOptOut: false };
  if (campus && campus !== "all") {
    filter.campus = campus;
  }

  const users = await User.find(filter).sort({ weeklyXp: -1 }).limit(40);
  const classmates = users
    .map((u) => {
      const isSelf = u._id.toString() === req.user!.userId;
      const masked = u.anonymousMode && !isSelf;
      const displayName = masked ? `Anonymous Scholar #${u._id.toString().slice(-4).toUpperCase()}` : u.name;
      return {
        id: masked ? `anon-${u._id.toString().slice(-4)}` : u._id.toString(),
        displayName,
        initials: masked ? "AS" : u.name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase(),
        campus: masked ? "Private" : u.campus,
        section: masked ? "Private" : u.section,
        level: u.level,
        totalXp: u.totalXp,
        weeklyXp: u.weeklyXp,
        streakDays: u.streakDays,
        badges: u.badges.map((b) => b.badgeCode),
        focusTopic: u.level >= 4 ? "Dynamic Programming" : "Trees & Indexing",
        isAnonymous: u.anonymousMode,
        isSelf,
      };
    })
    .filter((c) => !search || c.displayName.toLowerCase().includes(search) || c.focusTopic.toLowerCase().includes(search));

  res.json({ classmates });
});

router.get("/qa", requireAuth, (_req, res) => {
  res.json({ posts: qaPosts });
});

router.post("/qa", requireAuth, async (req, res) => {
  const { topic, question } = req.body as { topic?: string; question?: string };
  if (!question || question.trim().length < 5) {
    res.status(400).json({ error: "Question must be at least 5 characters" });
    return;
  }
  const user = await User.findById(req.user!.userId);
  const post: QaPost = {
    id: `qa-${Date.now()}`,
    authorName: user?.anonymousMode ? `Anonymous Scholar #${req.user!.userId.slice(-4).toUpperCase()}` : user?.name || "Student",
    topic: topic || "General",
    question: question.trim(),
    answers: [],
    createdAt: new Date().toISOString(),
  };
  qaPosts.unshift(post);
  res.status(201).json({ post });
});

router.post("/qa/:id/answer", requireAuth, async (req, res) => {
  const { text, accept } = req.body as { text?: string; accept?: boolean };
  const post = qaPosts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: "Discussion post not found" });
    return;
  }
  if (!text || text.trim().length < 5) {
    res.status(400).json({ error: "Answer must be at least 5 characters" });
    return;
  }
  const user = await User.findById(req.user!.userId);
  const ans = {
    id: `ans-${Date.now()}`,
    authorId: req.user!.userId,
    authorName: user?.anonymousMode ? `Anonymous Scholar #${req.user!.userId.slice(-4).toUpperCase()}` : user?.name || "Student",
    text: text.trim(),
    accepted: Boolean(accept),
  };
  post.answers.push(ans);

  let xpAwarded = 0;
  if (accept) {
    const xpRes = await awardXp({
      userId: req.user!.userId,
      ruleKey: "peer_help",
      sourceType: "peer_qa",
      sourceId: `${post.id}:${ans.id}`,
    });
    xpAwarded = xpRes.xpDelta;
  }

  res.status(201).json({ answer: ans, xpAwarded });
});

export default router;
