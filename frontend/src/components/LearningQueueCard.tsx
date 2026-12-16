"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DrippingIciclesSvg, FrozenFlameIcon } from "./FrozenFlameIcon";
import { FrostTrailCanvas, type FrostTrailHandle } from "./FrostTrailCanvas";

type QueueFilter = "all" | "assignments" | "quiz" | "coding";
type CometStage = "idle" | "rise" | "levitate" | "charge" | "strike";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function LearningQueueCard({
  streakDays,
  freezeTokens,
  frozenDates,
  quizCompleted,
  codingCountToday,
  onStartQuiz,
  onVerifyPractice,
  onFreezeToday,
  onResetFreeze,
  onNotice,
}: {
  streakDays: number;
  freezeTokens: number;
  frozenDates: string[];
  quizCompleted: boolean;
  codingCountToday: number;
  onStartQuiz: () => void;
  onVerifyPractice: (ruleKey: string, sourceId: string) => Promise<void>;
  onFreezeToday: () => Promise<void>;
  onResetFreeze: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [submittedIds, setSubmittedIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Hold-to-Freeze Comet state
  const [freezeArmed, setFreezeArmed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pointerPos, setPointerPos] = useState({ x: 0, y: 0 });
  const prevPointerRef = useRef({ x: 0, y: 0 });

  const [cometStage, setCometStage] = useState<CometStage>("idle");
  const [strikeTarget, setStrikeTarget] = useState({ x: 0, y: 0, pullX: 0, pullY: 0 });
  const [impactShockwave, setImpactShockwave] = useState(false);
  const [optimisticFrozen, setOptimisticFrozen] = useState(false);

  const todayCellRef = useRef<HTMLDivElement | null>(null);
  const cometElemRef = useRef<HTMLDivElement | null>(null);
  const trailRef = useRef<FrostTrailHandle | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isTodayFrozen = optimisticFrozen || frozenDates.includes(todayStr);
  const todayIdx = (new Date().getDay() + 6) % 7;
  const isDev = process.env.NODE_ENV !== "production";

  async function launchCometSequence(rect: DOMRect) {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const targetX = rect.left + rect.width / 2;
    const targetY = rect.top + rect.height / 2;
    const dx = targetX - cx;
    const dy = targetY - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const pullX = -(dx / dist) * 32;
    const pullY = -(dy / dist) * 32;

    setStrikeTarget({ x: targetX, y: targetY, pullX, pullY });

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setFreezeArmed(false);
      setOptimisticFrozen(true);
      try {
        await onFreezeToday();
      } catch {
        setOptimisticFrozen(false);
      }
      return;
    }

    setCometStage("rise");
    setTimeout(() => setCometStage("levitate"), 450);
    setTimeout(() => setCometStage("charge"), 950);
    setTimeout(() => setCometStage("strike"), 1200);
    setTimeout(async () => {
      setCometStage("idle");
      setFreezeArmed(false);
      setImpactShockwave(true);
      setOptimisticFrozen(true);
      trailRef.current?.burstAt(targetX, targetY);
      setTimeout(() => setImpactShockwave(false), 550);

      try {
        await onFreezeToday();
      } catch {
        setOptimisticFrozen(false);
      }
    }, 1480);
  }

  async function handleDevReset(replayAfter = false) {
    setFreezeArmed(false);
    setIsDragging(false);
    setCometStage("idle");
    setImpactShockwave(false);
    setOptimisticFrozen(false);
    trailRef.current?.clear();
    await onResetFreeze();
    if (replayAfter && todayCellRef.current) {
      await launchCometSequence(todayCellRef.current.getBoundingClientRect());
    }
  }

  useEffect(() => {
    if (!freezeArmed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFreezeArmed(false);
        setIsDragging(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [freezeArmed]);

  // Continuous frost trail emitter during moving stages of the 4-stage comet sequence
  useEffect(() => {
    if (cometStage === "idle") return;
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    const emitLoop = () => {
      const el = cometElemRef.current;
      if (el && (cometStage === "rise" || cometStage === "charge" || cometStage === "strike")) {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const vx = lastX ? cx - lastX : 0;
        const vy = lastY ? cy - lastY : 0;
        lastX = cx;
        lastY = cy;
        trailRef.current?.emitAt(cx, cy, vx, vy);
      }
      rafId = requestAnimationFrame(emitLoop);
    };

    rafId = requestAnimationFrame(emitLoop);
    return () => cancelAnimationFrame(rafId);
  }, [cometStage]);

  // Manual pointer hold-and-drag with continuous frost trail
  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (e: PointerEvent) => {
      const vx = e.clientX - prevPointerRef.current.x;
      const vy = e.clientY - prevPointerRef.current.y;
      prevPointerRef.current = { x: e.clientX, y: e.clientY };
      setPointerPos({ x: e.clientX, y: e.clientY });
      trailRef.current?.emitAt(e.clientX, e.clientY, vx, vy);
    };

    const handleUp = async (e: PointerEvent) => {
      setIsDragging(false);
      const rect = todayCellRef.current?.getBoundingClientRect();
      const hitToday =
        rect &&
        e.clientX >= rect.left - 14 &&
        e.clientX <= rect.right + 14 &&
        e.clientY >= rect.top - 14 &&
        e.clientY <= rect.bottom + 14;

      if (!hitToday || !rect) {
        onNotice("Drop onto the flaming present day to freeze your streak.");
        return;
      }

      await launchCometSequence(rect);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [isDragging, onFreezeToday, onNotice]);

  const assignments = [
    {
      id: "lab-06-btree",
      title: "Lab 06: B-Tree Insertion & Split Trace",
      subject: "Database Systems",
      due: "Due in 6h 20m",
      xp: 25,
    },
    {
      id: "tut-04-recurrence",
      title: "Tutorial Sheet 4: Recurrence Relations",
      subject: "Data Structures",
      due: "Due in 1d 4h",
      xp: 25,
    },
  ];

  async function handleAssignSubmit(id: string) {
    setBusyId(id);
    try {
      await onVerifyPractice("homework_on_time", id);
      setSubmittedIds((prev) => ({ ...prev, [id]: true }));
    } finally {
      setBusyId(null);
    }
  }

  const cx = typeof window !== "undefined" ? window.innerWidth / 2 : 500;
  const cy = typeof window !== "undefined" ? window.innerHeight / 2 : 400;

  return (
    <section className="card-elevated relative rounded-xl p-5 lg:col-span-7">
      <FrostTrailCanvas ref={trailRef} />

      {/* Freeze Arm Mode Backdrop */}
      <AnimatePresence>
        {(freezeArmed || cometStage !== "idle") && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!isDragging && cometStage === "idle") setFreezeArmed(false);
            }}
            className="fixed inset-0 z-40 bg-slate-900/70 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      {/* Dragging Frozen Flame Emblem */}
      {isDragging && (
        <div
          className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_18px_rgba(56,189,248,0.9)]"
          style={{ left: pointerPos.x, top: pointerPos.y }}
        >
          <FrozenFlameIcon className="h-12 w-12" />
        </div>
      )}

      {/* 4-Stage Choreographed Comet Overlay */}
      {cometStage !== "idle" && (
        <motion.div
          ref={cometElemRef}
          className="pointer-events-none fixed left-0 top-0 z-[70] -ml-10 -mt-10"
          initial={{ x: cx, y: typeof window !== "undefined" ? window.innerHeight + 60 : 900, scale: 0.9, rotate: 0 }}
          animate={
            cometStage === "rise"
              ? {
                  x: cx,
                  y: cy,
                  scale: 1.05,
                  rotate: 0,
                  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
                }
              : cometStage === "levitate"
                ? {
                    x: cx,
                    y: [cy - 6, cy + 6, cy - 4],
                    rotate: [-2, 2, -1],
                    scale: 1.08,
                    transition: { duration: 0.5, ease: "easeInOut" },
                  }
                : cometStage === "charge"
                  ? {
                      x: cx + strikeTarget.pullX,
                      y: cy + strikeTarget.pullY,
                      scale: 1.32,
                      rotate: -6,
                      transition: { duration: 0.25, ease: "easeOut" },
                    }
                  : {
                      x: strikeTarget.x,
                      y: strikeTarget.y,
                      scale: [1.32, 0.95, 1],
                      rotate: 12,
                      transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                    }
          }
        >
          <div className="relative flex h-20 w-20 items-center justify-center">
            <div
              className={`absolute inset-0 rounded-full blur-xl transition-opacity ${
                cometStage === "charge" ? "bg-sky-300/80 scale-125" : "bg-sky-400/45"
              }`}
            />
            <FrozenFlameIcon className="relative z-10 h-16 w-16 drop-shadow-[0_0_24px_rgba(56,189,248,0.95)]" />
          </div>
        </motion.div>
      )}

      {/* Top Compact 7-Day Streak & Freeze Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2D9] pb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Today&apos;s Learning Queue</h2>
          <p className="text-[11px] text-slate-500">
            Verifiable learning actions only — zero points for idle clicks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 tabular-nums text-[11px] font-semibold text-[#D97706]">
            {streakDays}d Streak
          </span>

          {/* Interactive Freezes Pill */}
          <div className={`relative ${freezeArmed ? "z-50" : ""}`}>
            {freezeArmed ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    prevPointerRef.current = { x: e.clientX, y: e.clientY };
                    setPointerPos({ x: e.clientX, y: e.clientY });
                    setIsDragging(true);
                  }}
                  className="flex cursor-grab items-center gap-1.5 rounded-full border-2 border-[#38BDF8] bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#0284C7] shadow-[0_0_22px_rgba(56,189,248,0.85)] active:cursor-grabbing"
                >
                  <FrozenFlameIcon className="h-4 w-4" />
                  <span>Hold me!</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFreezeArmed(false)}
                  className="rounded-full bg-white/90 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-white"
                >
                  Esc
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={freezeTokens <= 0 || isTodayFrozen}
                onClick={() => setFreezeArmed(true)}
                title={
                  isTodayFrozen
                    ? "Today is already frozen"
                    : freezeTokens > 0
                      ? "Click to arm Streak Freeze Comet"
                      : "No freeze tokens left"
                }
                className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 tabular-nums text-[11px] font-semibold text-[#0284C7] transition-colors hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {freezeTokens}/3 Freezes
              </button>
            )}
          </div>

          {isDev && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleDevReset(false)}
                className="rounded-md border border-[#E5E2D9] bg-[#F6F5F0] px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-[#EFECE4]"
              >
                Dev: Reset Freeze
              </button>
              <button
                type="button"
                onClick={() => handleDevReset(true)}
                className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-[#0284C7] hover:bg-sky-100"
              >
                Replay Comet
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 7-Day Tactile Strip */}
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {DAYS.map((day, idx) => {
          const isToday = idx === todayIdx;
          const isDone = idx < todayIdx && idx >= Math.max(0, todayIdx - streakDays);
          const isFrozenPast = !isDone && idx < todayIdx && freezeTokens < 2 && idx === todayIdx - 1;

          let pillStyle = "border-[#E5E2D9] bg-[#EFECE4] text-slate-500";
          let subLabel = "—";

          if (isToday && isTodayFrozen) {
            pillStyle =
              "border-sky-300 bg-gradient-to-b from-[#E0F2FE]/95 to-sky-100/90 text-[#0369A1] shadow-inner backdrop-blur-sm";
            subLabel = "Frozen";
          } else if (isToday && (freezeArmed || cometStage !== "idle")) {
            pillStyle =
              "z-50 border-2 border-[#F97316] bg-amber-50 text-[#C2410C] shadow-[0_0_20px_rgba(249,115,22,0.8)] ring-2 ring-[#FACC15]/75 animate-pulse";
            subLabel = "Drop here";
          } else if (isToday) {
            pillStyle = "border-[#2563EB] bg-blue-50 text-[#1D4ED8] ring-2 ring-[#2563EB]/20";
            subLabel = "Today";
          } else if (isDone) {
            pillStyle = "border-emerald-200 bg-[#059669] text-white";
            subLabel = "Done";
          } else if (isFrozenPast) {
            pillStyle = "border-amber-200 bg-[#D97706] text-white";
            subLabel = "Frozen";
          }

          return (
            <motion.div
              key={day}
              ref={isToday ? todayCellRef : undefined}
              animate={
                isToday && impactShockwave
                  ? { x: [0, -4, 4, -2, 2, 0], y: [0, 3, -3, 2, 0], scale: [1, 1.06, 0.98, 1] }
                  : { x: 0, y: 0, scale: 1 }
              }
              transition={{ duration: 0.35 }}
              className={`relative flex flex-col items-center justify-center rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${pillStyle}`}
            >
              <span>{day}</span>
              <span className="mt-0.5 text-[9px] uppercase tracking-wider">{subLabel}</span>
              {isToday && isTodayFrozen && <DrippingIciclesSvg />}
              {isToday && impactShockwave && (
                <motion.span
                  initial={{ scale: 0.7, opacity: 0.9 }}
                  animate={{ scale: 2.2, opacity: 0 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                  className="pointer-events-none absolute inset-0 rounded-lg border-2 border-[#38BDF8]"
                />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Segmented Filter */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {(
          [
            { id: "all", label: "All Due (4)" },
            { id: "quiz", label: "Daily Quiz" },
            { id: "assignments", label: "Assignments" },
            { id: "coding", label: "Coding" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
              filter === t.id
                ? "bg-[#1D4ED8] text-white"
                : "bg-[#EFECE4] text-slate-700 hover:bg-[#E5E2D9]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Queue Items */}
      <div className="mt-4 space-y-3">
        {(filter === "all" || filter === "quiz") && (
          <motion.div
            layout
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#1D4ED8] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  DAILY QUIZ
                </span>
                <span className="tabular-nums text-[11px] font-semibold text-[#1D4ED8]">
                  20 base + up to 40 bonus XP
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-900">
                Dynamic Programming &amp; Indexing — 4 Syllabus Questions
              </p>
            </div>
            <button
              type="button"
              onClick={onStartQuiz}
              disabled={quizCompleted}
              className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {quizCompleted ? "Completed Today" : "Start Daily Quiz"}
            </button>
          </motion.div>
        )}

        {(filter === "all" || filter === "assignments") &&
          assignments.map((a) => {
            const done = submittedIds[a.id];
            return (
              <motion.div
                key={a.id}
                layout
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-semibold">
                    <span className="rounded border border-[#E5E2D9] bg-white px-1.5 py-0.5 text-slate-700">
                      {a.subject}
                    </span>
                    <span className="tabular-nums text-[#D97706]">{a.due}</span>
                    <span className="tabular-nums text-[#059669]">+{a.xp} XP</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-900">{a.title}</p>
                </div>
                <button
                  type="button"
                  disabled={done || busyId === a.id}
                  onClick={() => handleAssignSubmit(a.id)}
                  className="rounded-lg border border-[#E5E2D9] bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-[#EFECE4] disabled:opacity-50"
                >
                  {done ? "Verified" : busyId === a.id ? "Verifying..." : "Submit / Verify"}
                </button>
              </motion.div>
            );
          })}

        {(filter === "all" || filter === "coding") && (
          <motion.div
            layout
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2D9] bg-[#F6F5F0] p-3.5"
          >
            <div className="min-w-[200px] flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">Daily Coding Practice Target</span>
                <span className="tabular-nums font-semibold text-[#059669]">
                  {Math.min(10, codingCountToday)} / 10 solved
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#059669] transition-all"
                  style={{ width: `${Math.min(100, (codingCountToday / 10) * 100)}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onVerifyPractice("coding_easy", `code-${Date.now()}`)}
              className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              Log / Verify Solve (+20 XP)
            </button>
          </motion.div>
        )}
      </div>
    </section>
  );
}
