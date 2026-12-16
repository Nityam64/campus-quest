"use client";

import { motion } from "framer-motion";
import {
  LayoutDashboard,
  BrainCircuit,
  Trophy,
  Swords,
  Users,
  Gift,
  UserCircle,
  ShieldCheck,
} from "lucide-react";

export type NavTab =
  | "overview"
  | "quiz"
  | "quests"
  | "leagues"
  | "community"
  | "store"
  | "profile"
  | "faculty";

const ICON_MAP: Record<NavTab, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  quiz: BrainCircuit,
  quests: Trophy,
  leagues: Swords,
  community: Users,
  store: Gift,
  profile: UserCircle,
  faculty: ShieldCheck,
};

export function LiquidBottomNav({
  items,
  activeTab,
  onSelect,
}: {
  items: { id: NavTab; label: string }[];
  activeTab: NavTab;
  onSelect: (id: NavTab) => void;
}) {
  return (
    <div className="pointer-events-none fixed bottom-3 left-0 right-0 z-40 flex justify-center px-3">
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-[#E5E2D9] bg-white/90 p-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.10)] backdrop-blur-md"
      >
        {items.map((item) => {
          const Icon = ICON_MAP[item.id];
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={active ? "page" : undefined}
              title={item.label}
              className={`relative flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                active ? "text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="liquidBubble"
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  className="absolute inset-0 rounded-xl bg-[#1D4ED8] shadow-sm"
                />
              )}
              <Icon className="relative z-10 h-4 w-4 shrink-0" />
              <span className={`relative z-10 whitespace-nowrap ${active ? "inline" : "hidden md:inline"}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
