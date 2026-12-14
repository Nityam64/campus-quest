"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { apiFetch } from "../lib/api";

export interface ClassmateItem {
  id: string;
  displayName: string;
  initials: string;
  campus: string;
  section: string;
  level: number;
  totalXp: number;
  weeklyXp: number;
  streakDays: number;
  badges: string[];
  focusTopic: string;
  isAnonymous: boolean;
  isSelf: boolean;
}

export interface QaPostItem {
  id: string;
  authorName: string;
  topic: string;
  question: string;
  answers: { id: string; authorName: string; text: string; accepted: boolean }[];
  createdAt: string;
}

const AVATAR_PALETTES = [
  "bg-blue-100 text-blue-800 border-blue-200",
  "bg-emerald-100 text-emerald-800 border-emerald-200",
  "bg-amber-100 text-amber-800 border-amber-200",
  "bg-rose-100 text-rose-800 border-rose-200",
  "bg-teal-100 text-teal-800 border-teal-200",
];

function getAvatarClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

export function ClassmatesPanel({
  classmates,
  qaPosts,
  onRefresh,
  onStatus,
}: {
  classmates: ClassmateItem[];
  qaPosts: QaPostItem[];
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
}) {
  const [campusFilter, setCampusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ClassmateItem | null>(null);
  const [newTopic, setNewTopic] = useState("Trees & Graphs");
  const [newQuestion, setNewQuestion] = useState("");
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  const filtered = classmates.filter((c) => {
    const matchCampus = campusFilter === "all" || c.campus === campusFilter;
    const matchSearch =
      !search ||
      c.displayName.toLowerCase().includes(search.toLowerCase()) ||
      c.focusTopic.toLowerCase().includes(search.toLowerCase());
    return matchCampus && matchSearch;
  });

  async function handlePostQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (newQuestion.trim().length < 5) return;
    await apiFetch("/api/community/qa", {
      method: "POST",
      body: JSON.stringify({ topic: newTopic, question: newQuestion }),
    });
    setNewQuestion("");
    onStatus("Syllabus doubt posted to Peer Q&A.");
    await onRefresh();
  }

  async function handlePostAnswer(postId: string, accept: boolean) {
    const text = answerDrafts[postId];
    if (!text || text.trim().length < 5) return;
    const res = await apiFetch<{ xpAwarded: number }>(`/api/community/qa/${postId}/answer`, {
      method: "POST",
      body: JSON.stringify({ text, accept }),
    });
    setAnswerDrafts((prev) => ({ ...prev, [postId]: "" }));
    onStatus(
      res.xpAwarded > 0
        ? `Accepted answer posted (+${res.xpAwarded} Peer Help XP).`
        : "Answer posted to discussion."
    );
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <section className="card-elevated rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Classmates Directory</h2>
            <p className="text-xs text-slate-500">
              Batch peers respecting anonymous mode and leaderboard opt-out settings.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Search name or topic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
            <select
              value={campusFilter}
              onChange={(e) => setCampusFilter(e.target.value)}
              className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="all">All Campuses</option>
              <option value="Campus A">Campus A</option>
              <option value="Campus B">Campus B</option>
              <option value="Campus C">Campus C</option>
              <option value="Campus D">Campus D</option>
            </select>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.slice(0, 12).map((c) => (
            <motion.button
              key={c.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setSelected(c)}
              className="flex items-start gap-3 rounded-xl border border-[#E5E2D9] bg-[#F6F5F0]/60 p-3.5 text-left transition-colors hover:border-[#1D4ED8]/40 hover:bg-white"
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold ${getAvatarClass(
                  c.displayName
                )}`}
              >
                {c.initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-slate-900">{c.displayName}</p>
                  <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 tabular-nums text-[11px] font-semibold text-[#1D4ED8]">
                    Lv {c.level}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {c.campus} · {c.section}
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">Focus: {c.focusTopic}</span>
                  <span className="tabular-nums font-medium text-[#D97706]">{c.streakDays}d streak</span>
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      <section className="card-elevated rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900">Peer Q&amp;A &amp; Doubt Discussion</h2>
        <p className="text-xs text-slate-500">
          Post syllabus doubts or submit accepted answers to earn verifiable Peer Help XP (15 XP, capped daily).
        </p>

        <form onSubmit={handlePostQuestion} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <select
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
            className="rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-2 text-xs text-slate-800"
          >
            <option value="Trees & Graphs">Trees &amp; Graphs</option>
            <option value="Dynamic Programming">Dynamic Programming</option>
            <option value="Indexing & B-Trees">Indexing &amp; B-Trees</option>
            <option value="Transactions">Transactions</option>
          </select>
          <input
            type="text"
            placeholder="Ask a syllabus question..."
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            className="flex-1 rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-2 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
          >
            Post Doubt
          </button>
        </form>

        <div className="mt-4 space-y-3">
          {qaPosts.map((p) => (
            <div key={p.id} className="rounded-xl border border-[#E5E2D9] bg-[#F6F5F0]/70 p-4">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-semibold text-slate-700">{p.authorName}</span>
                <span className="rounded-full bg-white px-2 py-0.5 border border-[#E5E2D9] text-slate-700">
                  {p.topic}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-slate-900">{p.question}</p>

              {p.answers.length > 0 && (
                <div className="mt-3 space-y-2 border-l-2 border-[#059669] pl-3">
                  {p.answers.map((a) => (
                    <div key={a.id} className="rounded-lg bg-white p-2.5 text-xs border border-[#E5E2D9]">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">{a.authorName}</span>
                        {a.accepted && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                            Accepted Answer
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-slate-700">{a.text}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  placeholder="Write a helpful answer..."
                  value={answerDrafts[p.id] || ""}
                  onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                  className="flex-1 rounded-lg border border-[#E5E2D9] bg-white px-3 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => handlePostAnswer(p.id, true)}
                  className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Submit &amp; Accept (+15 XP)
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]"
            onClick={() => setSelected(null)}
          >
            <motion.div
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-sm border-l border-[#E5E2D9] bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Classmate Profile
                </span>
                <button
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-[#E5E2D9] px-2.5 py-1 text-xs text-slate-600 hover:bg-[#F6F5F0]"
                >
                  Close
                </button>
              </div>

              <div className="mt-5 flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border text-sm font-bold ${getAvatarClass(
                    selected.displayName
                  )}`}
                >
                  {selected.initials}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{selected.displayName}</h3>
                  <p className="text-xs text-slate-500">
                    {selected.campus} · {selected.section}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-[#EFECE4] p-3 text-center">
                  <p className="text-[11px] text-slate-600">Level</p>
                  <p className="tabular-nums text-base font-semibold text-[#1D4ED8]">{selected.level}</p>
                </div>
                <div className="rounded-lg bg-[#EFECE4] p-3 text-center">
                  <p className="text-[11px] text-slate-600">Total XP</p>
                  <p className="tabular-nums text-base font-semibold text-slate-900">{selected.totalXp}</p>
                </div>
                <div className="rounded-lg bg-[#EFECE4] p-3 text-center">
                  <p className="text-[11px] text-slate-600">Streak</p>
                  <p className="tabular-nums text-base font-semibold text-[#D97706]">{selected.streakDays}d</p>
                </div>
              </div>

              <div className="mt-5">
                <p className="text-xs font-semibold text-slate-800">Current Study Focus</p>
                <p className="mt-1 rounded-lg border border-[#E5E2D9] bg-[#F6F5F0] px-3 py-2 text-xs text-slate-700">
                  {selected.focusTopic}
                </p>
              </div>

              <div className="mt-5">
                <p className="text-xs font-semibold text-slate-800">Earned Badges</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selected.badges.length > 0 ? (
                    selected.badges.map((b) => (
                      <span
                        key={b}
                        className="rounded-full border border-[#E5E2D9] bg-[#F6F5F0] px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {b}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500">No badges earned yet.</span>
                  )}
                </div>
              </div>

              <div className="mt-6 flex gap-2">
                <button
                  onClick={() => {
                    onStatus(`Sent study high-five to ${selected.displayName} (social recognition, 0 idle XP).`);
                    setSelected(null);
                  }}
                  className="flex-1 rounded-lg bg-[#1D4ED8] px-3 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Send Study High-Five
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
