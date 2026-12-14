import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import authRoutes from "./routes/auth.js";
import battleRoutes from "./routes/battles.js";
import communityRoutes from "./routes/community.js";
import facultyRoutes from "./routes/faculty.js";
import leaderboardRoutes from "./routes/leaderboard.js";
import questRoutes from "./routes/quests.js";
import quizRoutes from "./routes/quiz.js";
import storeRoutes from "./routes/store.js";
import xpRoutes from "./routes/xp.js";

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: [
        process.env.CORS_ORIGIN || "http://localhost:3000",
        process.env.CLIENT_URL || "http://localhost:3000",
        "http://127.0.0.1:3000",
      ],
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  const healthHandler = (_req: express.Request, res: express.Response) => {
    const dbState = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
    res.status(dbState === "connected" ? 200 : 503).json({
      status: dbState === "connected" ? "ok" : "degraded",
      service: "campus-quest-api",
      database: dbState,
    });
  };

  app.get("/health", healthHandler);
  app.get("/api/health", healthHandler);

  app.use("/api/auth", authRoutes);
  app.use("/api/xp", xpRoutes);
  app.use("/api/quiz", quizRoutes);
  app.use("/api/leaderboard", leaderboardRoutes);
  app.use("/api/battles", battleRoutes);
  app.use("/api/community", communityRoutes);
  app.use("/api/faculty", facultyRoutes);
  app.use("/api/store", storeRoutes);
  app.use("/api/quests", questRoutes);

  return app;
}
