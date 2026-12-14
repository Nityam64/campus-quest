import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { League, User } from "../models/index.js";
import { addSseClient } from "../services/sse.js";

const router = Router();

function formatBoardEntry(u: InstanceType<typeof User>, rank: number, requesterId: string) {
  const isSelf = u._id.toString() === requesterId;
  return {
    rank,
    userId: u.anonymousMode && !isSelf ? null : u._id.toString(),
    displayName: u.anonymousMode && !isSelf ? `Learner #${u._id.toString().slice(-4).toUpperCase()}` : u.name,
    campus: u.anonymousMode && !isSelf ? "Hidden" : u.campus,
    section: u.anonymousMode && !isSelf ? "Hidden" : u.section,
    level: u.level,
    weeklyXp: u.weeklyXp,
    totalXp: u.totalXp,
    streakDays: u.streakDays,
    isAnonymous: u.anonymousMode,
    isSelf,
  };
}

router.get("/league", requireAuth, async (req, res) => {
  const me = await User.findById(req.user!.userId);
  if (!me) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  let league = me.leagueId ? await League.findById(me.leagueId) : null;
  if (!league) {
    league = await League.findOne().sort({ createdAt: -1 });
  }

  if (!league) {
    res.json({ league: null, entries: [] });
    return;
  }

  const members = await User.find({
    _id: { $in: league.memberIds },
    leaderboardOptOut: false,
  })
    .sort({ weeklyXp: -1, totalXp: -1 })
    .limit(25);

  const entries = members.map((u, idx) => formatBoardEntry(u, idx + 1, req.user!.userId));
  res.json({
    league: {
      id: league._id.toString(),
      name: league.name,
      tier: league.tier,
      weekKey: league.weekKey,
      promotionCount: league.promotionCount,
      relegationCount: league.relegationCount,
    },
    entries,
  });
});

router.get("/batch", requireAuth, async (req, res) => {
  const campus = req.query.campus as string | undefined;
  const filter: Record<string, unknown> = { role: "student", leaderboardOptOut: false };
  if (campus && campus !== "all") {
    filter.campus = campus;
  }
  const users = await User.find(filter).sort({ totalXp: -1 }).limit(50);
  const entries = users.map((u, idx) => formatBoardEntry(u, idx + 1, req.user!.userId));
  res.json({ entries });
});

router.get("/stream", (req, res) => {
  const clientId = `sse-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  addSseClient(clientId, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId })}\n\n`);
});

export default router;
