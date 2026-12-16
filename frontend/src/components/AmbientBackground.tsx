"use client";

import { motion } from "framer-motion";

export function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Soft Cobalt Wash */}
      <motion.div
        animate={{ x: [0, 30, -15, 0], y: [0, -25, 15, 0] }}
        transition={{ duration: 24, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#DBEAFE] opacity-55 blur-3xl"
      />
      {/* Warm Amber Wash */}
      <motion.div
        animate={{ x: [0, -35, 20, 0], y: [0, 30, -15, 0] }}
        transition={{ duration: 28, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-[#FEF3C7] opacity-55 blur-3xl"
      />
      {/* Mint Wash */}
      <motion.div
        animate={{ x: [0, 20, -25, 0], y: [0, -20, 20, 0] }}
        transition={{ duration: 32, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -bottom-24 left-1/3 h-96 w-96 rounded-full bg-[#D1FAE5] opacity-50 blur-3xl"
      />
      {/* Subtle Tactile Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage: "radial-gradient(#CBD5E1 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
    </div>
  );
}
