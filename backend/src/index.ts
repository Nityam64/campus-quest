import "dotenv/config";
import { createApp } from "./app.js";
import { connectDB } from "./db.js";
import { User } from "./models/index.js";
import { runSeed } from "./scripts/seed.js";
import { ensureDefaultRules } from "./services/xpEngine.js";

const PORT = Number(process.env.PORT || 4000);

async function main() {
  await connectDB();
  await ensureDefaultRules();
  if ((await User.countDocuments()) === 0) {
    await runSeed(40);
  }
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[api] CampusQuest backend listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error("[api] Fatal startup error:", err);
  process.exit(1);
});
