"use client";

export function FrozenFlameIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="iceFlameOuter" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="45%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="iceFlameInner" x1="32" y1="22" x2="32" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#7DD3FC" />
        </linearGradient>
      </defs>
      {/* Outer Crystalline Flame */}
      <path
        d="M32 4C32 4 45 16 45 29C45 31.8 44 34.4 42.4 36.5C46 34.2 48.5 29.8 48.5 25C48.5 25 56 32.5 56 42.5C56 54.4 45.2 61 32 61C18.8 61 8 54.4 8 42.5C8 33.5 14.5 24 20 19C19.5 23 20.8 26.5 23 28.5C22.5 20.5 27.5 11.5 32 4Z"
        fill="url(#iceFlameOuter)"
        stroke="#0EA5E9"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Faceted Ice Highlight */}
      <path
        d="M32 20C32 20 40 28 40 37.5C40 45.5 36.4 52 32 52C27.6 52 24 45.5 24 37.5C24 28 32 20 32 20Z"
        fill="url(#iceFlameInner)"
        opacity="0.92"
      />
      {/* Frost Crystal Accents */}
      <path d="M16 14L18 19L23 21L18 23L16 28L14 23L9 21L14 19L16 14Z" fill="#BAE6FD" />
      <circle cx="49" cy="15" r="2.2" fill="#E0F2FE" />
    </svg>
  );
}

export function DrippingIciclesSvg() {
  return (
    <svg
      viewBox="0 0 80 14"
      preserveAspectRatio="none"
      className="pointer-events-none absolute -bottom-2.5 left-0 right-0 h-3 w-full"
      aria-hidden="true"
    >
      <path
        d="M0 0 H80 V2 L74 11 L69 2 L60 8 L54 2 L44 13 L38 2 L28 9 L22 2 L12 12 L6 2 L0 6 Z"
        fill="#BAE6FD"
        stroke="#7DD3FC"
        strokeWidth="1"
      />
    </svg>
  );
}
