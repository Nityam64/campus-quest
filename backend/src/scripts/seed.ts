import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../db.js";
import { League, QuizQuestion, TeamBattle, User } from "../models/index.js";
import { computeLevel, ensureDefaultRules } from "../services/xpEngine.js";

const CAMPUSES = ["Campus A", "Campus B", "Campus C", "Campus D"];
const SECTIONS = ["Section A", "Section B", "Section C"];

export async function runSeed(studentCount = Number(process.env.SEED_STUDENTS || 1000)) {
  await connectDB();
  await ensureDefaultRules();

  await Promise.all([
    User.deleteMany({}),
    League.deleteMany({}),
    QuizQuestion.deleteMany({}),
    TeamBattle.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash("password123", 8);

  const faculty = await User.create({
    email: "faculty1@campus.edu",
    passwordHash,
    name: "Prof. Ananya Rao",
    role: "faculty",
    campus: "Campus A",
    section: "Section A",
    batch: "Batch 2026",
  });

  const studentsToInsert = [];
  for (let i = 1; i <= studentCount; i++) {
    const totalXp = Math.floor(Math.random() * 2000);
    const weeklyXp = Math.floor(Math.random() * 300);
    studentsToInsert.push({
      email: `student${i}@campus.edu`,
      passwordHash,
      name: `Student ${i}`,
      role: "student" as const,
      campus: CAMPUSES[i % CAMPUSES.length],
      section: SECTIONS[i % SECTIONS.length],
      batch: "Batch 2026",
      totalXp,
      weeklyXp,
      level: computeLevel(totalXp),
      streakDays: Math.floor(Math.random() * 14),
      longestStreak: 14,
      freezeTokens: 2,
      lastActiveDate: new Date().toISOString().slice(0, 10),
    });
  }

  const insertedStudents = await User.insertMany(studentsToInsert);

  // Group into ~20-student level-matched leagues
  const weekKey = "2026-W50";
  const sorted = [...insertedStudents].sort((a, b) => a.level - b.level);
  for (let i = 0; i < sorted.length; i += 20) {
    const chunk = sorted.slice(i, i + 20);
    const tier = i < 200 ? "Bronze" : i < 500 ? "Silver" : i < 800 ? "Gold" : "Platinum";
    const league = await League.create({
      name: `${tier}-${Math.floor(i / 20) + 1}`,
      tier,
      weekKey,
      memberIds: chunk.map((u) => u._id),
      promotionCount: 4,
      relegationCount: 4,
    });
    await User.updateMany(
      { _id: { $in: chunk.map((u) => u._id) } },
      { $set: { leagueId: league._id } }
    );
  }

  // Approved quiz questions (2 subjects)
  await QuizQuestion.insertMany([
    {
      subject: "Data Structures",
      topic: "Trees & Graphs",
      weekNumber: 6,
      questionText: "What is the worst-case time complexity of searching in a balanced BST?",
      options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
      correctIndex: 1,
      difficulty: "easy",
      status: "approved",
      source: "faculty",
      createdBy: faculty.email,
      approvedBy: faculty.email,
      totalAttempts: 120,
      wrongAttempts: 18,
    },
    {
      subject: "Data Structures",
      topic: "Dynamic Programming",
      weekNumber: 6,
      questionText: "Which property is required for Dynamic Programming to apply?",
      options: ["Optimal substructure", "Randomness", "Greedy choice only", "Constant space"],
      correctIndex: 0,
      difficulty: "medium",
      status: "approved",
      source: "faculty",
      createdBy: faculty.email,
      approvedBy: faculty.email,
      totalAttempts: 95,
      wrongAttempts: 42,
    },
    {
      subject: "Database Systems",
      topic: "Indexing & B-Trees",
      weekNumber: 6,
      questionText: "Which index structure is most commonly used for range queries in MongoDB?",
      options: ["Hash Index", "B-Tree", "Bloom Filter", "Bitmap"],
      correctIndex: 1,
      difficulty: "easy",
      status: "approved",
      source: "faculty",
      createdBy: faculty.email,
      approvedBy: faculty.email,
      totalAttempts: 110,
      wrongAttempts: 25,
    },
    {
      subject: "Database Systems",
      topic: "Transactions",
      weekNumber: 6,
      questionText: "What does the 'I' in ACID stand for?",
      options: ["Integrity", "Isolation", "Indexing", "Idempotency"],
      correctIndex: 1,
      difficulty: "easy",
      status: "approved",
      source: "faculty",
      createdBy: faculty.email,
      approvedBy: faculty.email,
      totalAttempts: 130,
      wrongAttempts: 12,
    },
  ]);

  // 50 AI-generated pending_review questions for faculty review workflow
  const pendingQuestions = Array.from({ length: 50 }, (_, idx) => ({
    subject: idx % 2 === 0 ? "Data Structures" : "Database Systems",
    topic: idx % 2 === 0 ? "Graphs" : "Concurrency Control",
    weekNumber: 6,
    questionText: `Generated practice question #${idx + 1}: Identify the optimal approach.`,
    options: ["Option A", "Option B", "Option C", "Option D"],
    correctIndex: idx % 4,
    difficulty: "medium" as const,
    status: "pending_review" as const,
    source: "ai_generated" as const,
    createdBy: "ai-generator",
  }));
  await QuizQuestion.insertMany(pendingQuestions);

  await TeamBattle.create({
    title: "Campus A vs Campus B — Weekend Coding Sprint",
    type: "campus_vs_campus",
    status: "live",
    startsAt: new Date(Date.now() - 3600 * 1000),
    endsAt: new Date(Date.now() + 48 * 3600 * 1000),
    teams: [
      { teamId: "campus-a", name: "Campus A", score: 420, memberCount: 250 },
      { teamId: "campus-b", name: "Campus B", score: 390, memberCount: 250 },
    ],
  });

  console.log(`[seed] Seeded ${insertedStudents.length} students, leagues, quiz bank, and live battle.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSeed()
    .then(() => disconnectDB())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
