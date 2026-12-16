"use client";

import { useState } from "react";
import { motion } from "framer-motion";

export interface ProfileData {
  collectedBadges: {
    code: string;
    name: string;
    category: string;
    tier: string;
    description: string;
    earnedAt: string;
  }[];
  lockedBadges: {
    code: string;
    name: string;
    category: string;
    tier: string;
    description: string;
    current: number;
    target: number;
    percent: number;
  }[];
  streakCalendar: {
    date: string;
    dayNum: number;
    status: "solved" | "frozen" | "missed";
    questionsSolved: number;
    quizzesCompleted: number;
  }[];
  contributionGrid: {
    date: string;
    count: number;
    tier: number;
  }[];
  recentEvents: {
    _id: string;
    ruleKey: string;
    ruleVersion: number;
    xpDelta: number;
    sourceType: string;
    voided: boolean;
    voidReason?: string;
    createdAt: string;
  }[];
}

export function ProfileHub({
  user,
  profile,
  onTogglePrivacy,
}: {
  user: {
    name: string;
    role: string;
    campus: string;
    section: string;
    batch: string;
    level: number;
    totalXp: number;
    streakDays: number;
    longestStreak: number;
    freezeTokens: number;
    anonymousMode: boolean;
    leaderboardOptOut: boolean;
  };
  profile: ProfileData;
  onTogglePrivacy: (field: "anonymousMode" | "leaderboardOptOut") => Promise<void>;
}) {
  const [selectedDay, setSelectedDay] = useState(
    profile.streakCalendar[profile.streakCalendar.length - 1] || null
  );
  const [hoveredCell, setHoveredCell] = useState<{ date: string; count: number } | null>(null);

  const levelBaseXp = Math.pow(user.level - 1, 2) * 100;
  const nextLevelXp = Math.pow(user.level, 2) * 100;
  const levelPct = Math.min(
    100,
    Math.max(0, Math.round(((user.totalXp - levelBaseXp) / Math.max(1, nextLevelXp - levelBaseXp)) * 100))
  );

  // Group 112 days into 16 columns of 7 days
  const weeks: ProfileData["contributionGrid"][] = [];
  for (let i = 0; i < profile.contributionGrid.length; i += 7) {
    weeks.push(profile.contributionGrid.slice(i, i + 7));
  }

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <section className="card-elevated rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-slate-900">{user.name}</h1>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#1D4ED8] border border-blue-200">
                {user.role}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {user.campus} · {user.section} · {user.batch}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onTogglePrivacy("anonymousMode")}
              className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-[#EFECE4]"
            >
              Anonymous Mode: {user.anonymousMode ? "ON" : "OFF"}
            </button>
            <button
              onClick={() => onTogglePrivacy("leaderboardOptOut")}
              className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-[#EFECE4]"
            >
              Opt Out Public Boards: {user.leaderboardOptOut ? "ON" : "OFF"}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-[#EFECE4] p-3.5">
            <p className="text-[11px] font-medium text-slate-600">Level</p>
            <p className="mt-0.5 tabular-nums text-xl font-semibold text-[#1D4ED8]">Lv {user.level}</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-[#1D4ED8]" style={{ width: `${levelPct}%` }} />
            </div>
          </div>
          <div className="rounded-xl bg-[#EFECE4] p-3.5">
            <p className="text-[11px] font-medium text-slate-600">Total XP</p>
            <p className="mt-0.5 tabular-nums text-xl font-semibold text-slate-900">{user.totalXp}</p>
            <p className="mt-1 text-[11px] text-slate-500">Next: {nextLevelXp} XP</p>
          </div>
          <div className="rounded-xl bg-[#EFECE4] p-3.5">
            <p className="text-[11px] font-medium text-slate-600">Active Streak</p>
            <p className="mt-0.5 tabular-nums text-xl font-semibold text-[#D97706]">{user.streakDays}d</p>
            <p className="mt-1 text-[11px] text-slate-500">Best: {user.longestStreak}d</p>
          </div>
          <div className="rounded-xl bg-[#EFECE4] p-3.5">
            <p className="text-[11px] font-medium text-slate-600">Freeze Tokens</p>
            <p className="mt-0.5 tabular-nums text-xl font-semibold text-[#059669]">{user.freezeTokens}</p>
            <p className="mt-1 text-[11px] text-slate-500">Zero negative points</p>
          </div>
        </div>
      </section>

      {/* Badges Showcase: Collected & Locked */}
      <section className="card-elevated rounded-2xl p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Badges Showcase</h2>
        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#059669]">
              Collected ({profile.collectedBadges.length})
            </p>
            <div className="mt-2.5 space-y-2.5">
              {profile.collectedBadges.length === 0 ? (
                <p className="text-xs text-slate-500">Complete a quest or quiz to earn your first badge.</p>
              ) : (
                profile.collectedBadges.map((b) => (
                  <motion.div
                    key={b.code}
                    whileHover={{ y: -2 }}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">{b.name}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#059669] border border-emerald-200">
                        {b.tier} · {b.category}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{b.description}</p>
                  </motion.div>
                ))
              )}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Locked &amp; In Progress ({profile.lockedBadges.length})
            </p>
            <div className="mt-2.5 space-y-2.5">
              {profile.lockedBadges.map((b) => (
                <div
                  key={b.code}
                  className="rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">{b.name}</span>
                    <span className="tabular-nums text-[11px] font-semibold text-[#1D4ED8]">
                      {b.current} / {b.target} ({b.percent}%)
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{b.description}</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8] transition-all duration-500"
                      style={{ width: `${b.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Streak Calendar & Questions Solved Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="card-elevated rounded-2xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Question-Solving Streak Calendar</h2>
            <span className="text-[11px] text-slate-500">Last 30 days</span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {profile.streakCalendar.map((d) => {
              const isSelected = selectedDay?.date === d.date;
              const color =
                d.status === "solved"
                  ? "bg-[#059669] text-white"
                  : d.status === "frozen"
                    ? "bg-[#D97706] text-white"
                    : "bg-[#EFECE4] text-slate-600";
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDay(d)}
                  className={`flex h-8 items-center justify-center rounded-lg tabular-nums text-xs font-medium transition-transform active:scale-95 ${color} ${
                    isSelected ? "ring-2 ring-[#1D4ED8] ring-offset-1" : ""
                  }`}
                >
                  {d.dayNum}
                </button>
              );
            })}
          </div>
          {selectedDay && (
            <div className="mt-3 rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-3 text-xs">
              <p className="font-semibold text-slate-900">
                {selectedDay.date} ·{" "}
                <span className="capitalize text-[#1D4ED8]">{selectedDay.status}</span>
              </p>
              <p className="mt-0.5 tabular-nums text-slate-600">
                {selectedDay.questionsSolved} questions solved · {selectedDay.quizzesCompleted} micro-quiz
              </p>
            </div>
          )}
        </section>

        <section className="card-elevated rounded-2xl p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Questions Solved Grid (16 Weeks)</h2>
            <span className="tabular-nums text-[11px] text-slate-600">
              {hoveredCell
                ? `${hoveredCell.date}: ${hoveredCell.count} questions solved`
                : "Hover or focus any cell"}
            </span>
          </div>
          <div className="mt-4 overflow-x-auto pb-2">
            <div className="inline-flex gap-1.5">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1.5">
                  {week.map((cell) => {
                    const bg =
                      cell.tier === 0
                        ? "bg-[#EFECE4]"
                        : cell.tier === 1
                          ? "bg-emerald-200"
                          : cell.tier === 2
                            ? "bg-emerald-400"
                            : cell.tier === 3
                              ? "bg-[#059669]"
                              : "bg-[#1D4ED8]";
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        aria-label={`${cell.date}: ${cell.count} questions solved`}
                        onMouseEnter={() => setHoveredCell(cell)}
                        onFocus={() => setHoveredCell(cell)}
                        className={`h-3.5 w-3.5 rounded-[3px] ${bg} focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-slate-500">
            <span>Less</span>
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#EFECE4]" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-200" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#059669]" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#1D4ED8]" />
            <span>More (10+)</span>
          </div>
        </section>
      </div>

      {/* Auditable XP Ledger Preview */}
      <section className="card-elevated rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-slate-900">Recent Auditable XP Events</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E2D9] text-slate-500">
              <tr>
                <th className="py-2 pr-3">Rule</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Version</th>
                <th className="py-2 pr-3 text-right">XP</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2D9]">
              {profile.recentEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-slate-500">
                    No XP events recorded yet.
                  </td>
                </tr>
              ) : (
                profile.recentEvents.map((ev) => (
                  <tr key={ev._id} className={ev.voided ? "opacity-50 line-through" : ""}>
                    <td className="py-2 pr-3 font-mono text-slate-900">{ev.ruleKey}</td>
                    <td className="py-2 pr-3 text-slate-600">{ev.sourceType}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600">v{ev.ruleVersion}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-[#059669]">
                      +{ev.xpDelta}
                    </td>
                    <td className="py-2 text-slate-600">
                      {ev.voided ? `Voided (${ev.voidReason})` : "Verified"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
