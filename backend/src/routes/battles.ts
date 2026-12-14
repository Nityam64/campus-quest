import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { BattleSubmission, TeamBattle } from "../models/index.js";
import { broadcastEvent } from "../services/sse.js";
import { awardXp } from "../services/xpEngine.js";

const router = Router();

router.get("/", requireAuth, async (_req, res) => {
  const battles = await TeamBattle.find().sort({ startsAt: -1 }).limit(10);
  res.json({ battles });
});

router.post("/:id/submit", requireAuth, async (req, res) => {
  const { teamId, problemId, difficulty } = req.body as {
    teamId: string;
    problemId: string;
    difficulty?: "easy" | "medium" | "hard";
  };
  const battle = await TeamBattle.findById(req.params.id);
  if (!battle || battle.status !== "live") {
    res.status(404).json({ error: "Live battle not found" });
    return;
  }

  const ruleKey =
    difficulty === "hard" ? "coding_hard" : difficulty === "medium" ? "coding_medium" : "coding_easy";

  const xpRes = await awardXp({
    userId: req.user!.userId,
    ruleKey,
    sourceType: "team_battle",
    sourceId: `${battle._id.toString()}:${problemId}`,
    idempotencyKey: `battle-${battle._id.toString()}-${req.user!.userId}-${problemId}`,
  });

  const points = xpRes.awarded ? xpRes.xpDelta : 10;

  const updated = await TeamBattle.findOneAndUpdate(
    { _id: battle._id, "teams.teamId": teamId },
    { $inc: { "teams.$.score": points } },
    { new: true }
  );

  await BattleSubmission.create({
    battleId: battle._id,
    userId: req.user!.userId,
    teamId,
    problemId,
    xpAwarded: points,
  });

  if (updated) {
    broadcastEvent("battle_update", {
      battleId: updated._id.toString(),
      teams: updated.teams,
    });
  }

  res.status(201).json({ battle: updated, pointsAwarded: points });
});

export default router;
