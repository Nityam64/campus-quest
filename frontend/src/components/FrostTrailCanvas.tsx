"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface FrostTrailHandle {
  emitAt: (x: number, y: number, vx?: number, vy?: number) => void;
  burstAt: (x: number, y: number) => void;
  clear: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  isShard: boolean;
  rotation: number;
}

const COLORS = ["#E0F2FE", "#BAE6FD", "#7DD3FC", "#38BDF8", "#0EA5E9"];

export const FrostTrailCanvas = forwardRef<FrostTrailHandle>(function FrostTrailCanvas(_, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const reducedMotionRef = useRef(false);

  useImperativeHandle(ref, () => ({
    emitAt(x: number, y: number, vx = 0, vy = 0) {
      if (reducedMotionRef.current) return;
      for (let i = 0; i < 3; i++) {
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 14,
          vx: -vx * 0.12 + (Math.random() - 0.5) * 1.4,
          vy: -vy * 0.12 + (Math.random() - 0.5) * 1.4,
          size: 2.5 + Math.random() * 4.5,
          life: 0,
          maxLife: 20 + Math.random() * 10, // ~330-450ms at 60fps
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          isShard: Math.random() > 0.4,
          rotation: Math.random() * Math.PI * 2,
        });
      }
    },
    burstAt(x: number, y: number) {
      if (reducedMotionRef.current) return;
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
        const speed = 2.5 + Math.random() * 4.5;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3 + Math.random() * 5,
          life: 0,
          maxLife: 24 + Math.random() * 10,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          isShard: true,
          rotation: angle,
        });
      }
    },
    clear() {
      particlesRef.current = [];
    },
  }));

  useEffect(() => {
    reducedMotionRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life += 1;
        if (p.life >= p.maxLife) {
          list.splice(i, 1);
          continue;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        const progress = p.life / p.maxLife;
        const alpha = 1 - progress;
        const s = p.size * (1 - progress * 0.65);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.isShard) {
          // Diamond crystalline shard
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.55, 0);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.55, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Soft frost mist puff
          ctx.beginPath();
          ctx.arc(0, 0, s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[65]"
    />
  );
});
