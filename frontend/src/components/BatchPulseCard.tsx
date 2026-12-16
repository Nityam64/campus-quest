"use client";

import { useState } from "react";
import type { ClassmateItem } from "./ClassmatesPanel";

type FeedFilter = "all" | "quests" | "buddies" | "qa";

export function BatchPulseCard({
  classmates,
  qaCount,
  onOpenCommunity,
}: {
  classmates: ClassmateItem[];
  qaCount: number;
  onOpenCommunity: () => void;
}) {
  const [filter, setFilter] = useState<FeedFilter>("all");

  const feedItems = classmates.slice(0, 6).map((c, idx) => {
    const categories: Array<{ type: FeedFilter; action: string; xp: number; time: string }> = [
      { type: "quests", action: `Completed ${c.focusTopic} Quest`, xp: 40, time: `${(idx + 1) * 3}m ago` },
      { type: "qa", action: "Accepted Peer Q&A Answer", xp: 15, time: `${(idx + 2) * 5}m ago` },
      { type: "buddies", action: `Maintained ${c.streakDays}d Streak`, xp: 20, time: `${(idx + 3) * 4}m ago` },
    ];
    const meta = categories[idx % categories.length];
    return {
      id: c.id,
      displayName: c.displayName,
      initials: c.initials,
      focusTopic: c.focusTopic,
      ...meta,
    };
  });

  const visibleFeed =
    filter === "all" ? feedItems : feedItems.filter((item) => item.type === filter);

  const activeTodayCount = classmates.length;
  const streaksAliveCount = classmates.filter((c) => c.streakDays > 0).length;

  return (
    <section className="card-elevated flex flex-col justify-between rounded-xl p-5 lg:col-span-5">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E2D9] pb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Batch Pulse &amp; Peer Feed</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#059669]" />
              Live
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenCommunity}
            className="text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            View all
          </button>
        </div>

        {/* Compact Batch Summary Strip */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-[#EFF6FF] px-2.5 py-2 text-center">
            <p className="text-[10px] font-medium text-slate-600">Active Today</p>
            <p className="tabular-nums text-sm font-semibold text-[#1D4ED8]">{activeTodayCount}</p>
          </div>
          <div className="rounded-lg bg-[#FFFBEB] px-2.5 py-2 text-center">
            <p className="text-[10px] font-medium text-slate-600">Streaks Alive</p>
            <p className="tabular-nums text-sm font-semibold text-[#D97706]">{streaksAliveCount}</p>
          </div>
          <div className="rounded-lg bg-[#ECFDF5] px-2.5 py-2 text-center">
            <p className="text-[10px] font-medium text-slate-600">Doubts Solved</p>
            <p className="tabular-nums text-sm font-semibold text-[#059669]">{qaCount}</p>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All" },
              { id: "quests", label: "Quests & XP" },
              { id: "buddies", label: "Study Buddies" },
              { id: "qa", label: "Peer Q&A" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                filter === chip.id
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-[#EFECE4] text-slate-700 hover:bg-[#E5E2D9]"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Rich Activity Rows */}
        <div className="mt-3 space-y-2">
          {visibleFeed.slice(0, 4).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={onOpenCommunity}
              className="flex w-full items-center justify-between rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-2 text-left text-xs transition-colors hover:border-[#1D4ED8]/40 hover:bg-white"
            >
              <div className="flex min-w-0 items-center gap-2.5 pr-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E5E2D9] bg-white text-[10px] font-bold text-slate-700">
                  {item.initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{item.displayName}</p>
                  <p className="truncate text-[11px] text-slate-600">
                    {item.action} · {item.time}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 tabular-nums text-[11px] font-semibold text-[#059669]">
                +{item.xp} XP
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Active Study Partners Strip */}
      <div className="mt-4 border-t border-[#E5E2D9] pt-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-700">Active Study Partners</span>
          <button
            type="button"
            onClick={onOpenCommunity}
            className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
          >
            Join topic
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {classmates.slice(0, 3).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={onOpenCommunity}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-1 text-[11px] text-slate-700 hover:bg-[#EFECE4]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
              <span className="font-medium">{c.displayName}</span>
              <span className="text-slate-500">· {c.focusTopic}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
