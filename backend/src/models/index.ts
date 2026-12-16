import mongoose, { Schema, type Document } from "mongoose";

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  name: string;
  role: "student" | "faculty" | "admin";
  campus: string;
  section: string;
  batch: string;
  totalXp: number;
  weeklyXp: number;
  level: number;
  streakDays: number;
  longestStreak: number;
  freezeTokens: number;
  frozenDates: string[];
  lastActiveDate: string | null;
  leagueId: mongoose.Types.ObjectId | null;
  anonymousMode: boolean;
  leaderboardOptOut: boolean;
  lastTestScore: number | null;
  badges: { badgeCode: string; earnedAt: Date }[];
  createdAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ["student", "faculty", "admin"], default: "student" },
    campus: { type: String, default: "Campus A" },
    section: { type: String, default: "Section A" },
    batch: { type: String, default: "Batch 2026" },
    totalXp: { type: Number, default: 0, min: 0 },
    weeklyXp: { type: Number, default: 0, min: 0 },
    level: { type: Number, default: 1, min: 1 },
    streakDays: { type: Number, default: 0, min: 0 },
    longestStreak: { type: Number, default: 0, min: 0 },
    freezeTokens: { type: Number, default: 2, min: 0 },
    frozenDates: { type: [String], default: [] },
    lastActiveDate: { type: String, default: null },
    leagueId: { type: Schema.Types.ObjectId, ref: "League", default: null },
    anonymousMode: { type: Boolean, default: false },
    leaderboardOptOut: { type: Boolean, default: false },
    lastTestScore: { type: Number, default: null },
    badges: [
      {
        badgeCode: { type: String, required: true },
        earnedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

UserSchema.index({ leagueId: 1, weeklyXp: -1 });
UserSchema.index({ campus: 1, batch: 1, totalXp: -1 });
UserSchema.index({ lastActiveDate: 1 });

export const User = mongoose.model<IUser>("User", UserSchema);

export interface IXpRule extends Document {
  key: string;
  label: string;
  xpValue: number;
  dailyCap: number | null;
  perItemCap: number | null;
  formula: string | null;
  version: number;
  active: boolean;
  updatedBy: string;
  updatedAt: Date;
}

const XpRuleSchema = new Schema<IXpRule>(
  {
    key: { type: String, required: true, unique: true },
    label: { type: String, required: true },
    xpValue: { type: Number, required: true, min: 0 },
    dailyCap: { type: Number, default: null },
    perItemCap: { type: Number, default: null },
    formula: { type: String, default: null },
    version: { type: Number, default: 1 },
    active: { type: Boolean, default: true },
    updatedBy: { type: String, default: "system" },
  },
  { timestamps: true }
);

export const XpRule = mongoose.model<IXpRule>("XpRule", XpRuleSchema);

export interface IXpEvent extends Document {
  userId: mongoose.Types.ObjectId;
  ruleKey: string;
  ruleVersion: number;
  xpDelta: number;
  sourceType: string;
  sourceId: string;
  idempotencyKey?: string;
  metadata: Record<string, unknown>;
  voided: boolean;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: Date;
  createdAt: Date;
}

const XpEventSchema = new Schema<IXpEvent>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    ruleKey: { type: String, required: true },
    ruleVersion: { type: Number, required: true },
    xpDelta: { type: Number, required: true },
    sourceType: { type: String, required: true },
    sourceId: { type: String, required: true },
    idempotencyKey: { type: String },
    metadata: { type: Schema.Types.Mixed, default: {} },
    voided: { type: Boolean, default: false },
    voidReason: { type: String },
    voidedBy: { type: String },
    voidedAt: { type: Date },
  },
  { timestamps: true }
);

XpEventSchema.index({ userId: 1, createdAt: -1 });
XpEventSchema.index({ userId: 1, ruleKey: 1, createdAt: -1 });
XpEventSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
XpEventSchema.index({ voided: 1, createdAt: -1 });

export const XpEvent = mongoose.model<IXpEvent>("XpEvent", XpEventSchema);

export interface IQuizQuestion extends Document {
  subject: string;
  topic: string;
  weekNumber: number;
  questionText: string;
  options: string[];
  correctIndex: number;
  difficulty: "easy" | "medium" | "hard";
  status: "pending_review" | "approved" | "rejected";
  source: "faculty" | "ai_generated";
  editedByFaculty: boolean;
  createdBy: string;
  approvedBy?: string;
  totalAttempts: number;
  wrongAttempts: number;
  createdAt: Date;
}

const QuizQuestionSchema = new Schema<IQuizQuestion>(
  {
    subject: { type: String, required: true },
    topic: { type: String, required: true },
    weekNumber: { type: Number, required: true },
    questionText: { type: String, required: true },
    options: { type: [String], required: true },
    correctIndex: { type: Number, required: true },
    difficulty: { type: String, enum: ["easy", "medium", "hard"], default: "medium" },
    status: {
      type: String,
      enum: ["pending_review", "approved", "rejected"],
      default: "pending_review",
    },
    source: { type: String, enum: ["faculty", "ai_generated"], default: "faculty" },
    editedByFaculty: { type: Boolean, default: false },
    createdBy: { type: String, default: "faculty" },
    approvedBy: { type: String },
    totalAttempts: { type: Number, default: 0 },
    wrongAttempts: { type: Number, default: 0 },
  },
  { timestamps: true }
);

QuizQuestionSchema.index({ status: 1, subject: 1, weekNumber: 1 });
QuizQuestionSchema.index({ topic: 1 });

export const QuizQuestion = mongoose.model<IQuizQuestion>("QuizQuestion", QuizQuestionSchema);

export interface IQuizAttempt extends Document {
  userId: mongoose.Types.ObjectId;
  dateKey: string;
  questionIds: mongoose.Types.ObjectId[];
  answers: number[];
  score: number;
  maxScore: number;
  durationMs: number;
  xpAwarded: number;
  flagged: boolean;
  flagReason?: string;
  createdAt: Date;
}

const QuizAttemptSchema = new Schema<IQuizAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    dateKey: { type: String, required: true },
    questionIds: [{ type: Schema.Types.ObjectId, ref: "QuizQuestion" }],
    answers: [Number],
    score: { type: Number, required: true },
    maxScore: { type: Number, required: true },
    durationMs: { type: Number, required: true },
    xpAwarded: { type: Number, default: 0 },
    flagged: { type: Boolean, default: false },
    flagReason: { type: String },
  },
  { timestamps: true }
);

QuizAttemptSchema.index({ userId: 1, dateKey: 1 }, { unique: true });
QuizAttemptSchema.index({ flagged: 1, createdAt: -1 });

export const QuizAttempt = mongoose.model<IQuizAttempt>("QuizAttempt", QuizAttemptSchema);

export interface ILeague extends Document {
  name: string;
  tier: "Bronze" | "Silver" | "Gold" | "Platinum";
  weekKey: string;
  memberIds: mongoose.Types.ObjectId[];
  promotionCount: number;
  relegationCount: number;
}

const LeagueSchema = new Schema<ILeague>(
  {
    name: { type: String, required: true },
    tier: { type: String, enum: ["Bronze", "Silver", "Gold", "Platinum"], default: "Bronze" },
    weekKey: { type: String, required: true },
    memberIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    promotionCount: { type: Number, default: 4 },
    relegationCount: { type: Number, default: 4 },
  },
  { timestamps: true }
);

LeagueSchema.index({ weekKey: 1, tier: 1 });

export const League = mongoose.model<ILeague>("League", LeagueSchema);

export interface ITeamBattle extends Document {
  title: string;
  type: "section_vs_section" | "campus_vs_campus";
  teams: { teamId: string; name: string; score: number; memberCount: number }[];
  status: "upcoming" | "live" | "completed";
  startsAt: Date;
  endsAt: Date;
}

const TeamBattleSchema = new Schema<ITeamBattle>(
  {
    title: { type: String, required: true },
    type: { type: String, enum: ["section_vs_section", "campus_vs_campus"], required: true },
    teams: [
      {
        teamId: { type: String, required: true },
        name: { type: String, required: true },
        score: { type: Number, default: 0 },
        memberCount: { type: Number, default: 0 },
      },
    ],
    status: { type: String, enum: ["upcoming", "live", "completed"], default: "live" },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
  },
  { timestamps: true }
);

TeamBattleSchema.index({ status: 1, endsAt: 1 });

export const TeamBattle = mongoose.model<ITeamBattle>("TeamBattle", TeamBattleSchema);

export interface IBattleSubmission extends Document {
  battleId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  teamId: string;
  problemId: string;
  xpAwarded: number;
  createdAt: Date;
}

const BattleSubmissionSchema = new Schema<IBattleSubmission>(
  {
    battleId: { type: Schema.Types.ObjectId, ref: "TeamBattle", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    teamId: { type: String, required: true },
    problemId: { type: String, required: true },
    xpAwarded: { type: Number, required: true },
  },
  { timestamps: true }
);

BattleSubmissionSchema.index({ battleId: 1, teamId: 1, createdAt: -1 });
BattleSubmissionSchema.index({ battleId: 1, userId: 1 });

export const BattleSubmission = mongoose.model<IBattleSubmission>(
  "BattleSubmission",
  BattleSubmissionSchema
);

export interface IAuditLog extends Document {
  action: "xp_void" | "rule_update" | "anomaly_flag" | "quiz_approval";
  actorId: string;
  targetUserId?: mongoose.Types.ObjectId;
  targetId?: string;
  reason: string;
  details: Record<string, unknown>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    action: {
      type: String,
      enum: ["xp_void", "rule_update", "anomaly_flag", "quiz_approval"],
      required: true,
    },
    actorId: { type: String, required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: "User" },
    targetId: { type: String },
    reason: { type: String, required: true },
    details: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ targetUserId: 1, createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);
