import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { AuditLog, User } from "../models/index.js";

const router = Router();

const STORE_ITEMS = [
  { id: "perk-event", name: "Tech Fest Priority Pass", category: "Event Pass", costXp: 150, stock: 50 },
  { id: "perk-mentor", name: "1:1 Alumni Mentor Session", category: "Mentorship", costXp: 300, stock: 20 },
  { id: "perk-hoodie", name: "CampusQuest Varsity Hoodie", category: "Merchandise", costXp: 600, stock: 15 },
  { id: "perk-coffee", name: "Campus Cafe Voucher", category: "Campus Perk", costXp: 100, stock: 100 },
];

router.get("/items", requireAuth, async (req, res) => {
  const redemptions = await AuditLog.find({
    targetUserId: req.user!.userId,
    action: "rule_update",
    reason: { $regex: /^Redeemed:/ },
  })
    .sort({ createdAt: -1 })
    .limit(20);

  res.json({ items: STORE_ITEMS, redemptions });
});

router.post("/redeem", requireAuth, async (req, res) => {
  const { itemId } = req.body as { itemId?: string };
  const item = STORE_ITEMS.find((i) => i.id === itemId);
  if (!item) {
    res.status(404).json({ error: "Reward item not found" });
    return;
  }

  const user = await User.findById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.totalXp < item.costXp) {
    res.status(400).json({ error: `Insufficient XP (need ${item.costXp} XP, have ${user.totalXp} XP)` });
    return;
  }

  user.totalXp -= item.costXp;
  await user.save();

  await AuditLog.create({
    action: "rule_update",
    actorId: user.email,
    targetUserId: user._id,
    targetId: item.id,
    reason: `Redeemed: ${item.name} (-${item.costXp} XP)`,
    details: { itemId: item.id, costXp: item.costXp },
  });

  res.json({ ok: true, item, remainingXp: user.totalXp });
});

export default router;
