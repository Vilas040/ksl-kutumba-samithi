// Filter Coffee palette landing page decorative background layer.
// Meets exact specification:
// - Absolutely positioned layer with aria-hidden, pointer-events: none, z-index below header and content.
// - Clipped to the hero area so it never paints over the header.
// - Soft caramel glow (top right) and cardamom green glow (bottom left).
// - Faint repeating dotted pattern (4-6% opacity).
// - Floating Kannada chips in LEFT and RIGHT gutters only (at most 8 on desktop, 4 on tablet, none on phones).
// - Distance >= 24px from header, hero card, and each other. Rotation <= +-2 deg.
// - Uniform style: --surface at 70%, 1px --border, --text, Kannada text >= 15px, line-height 1.6, tiny dot in caramel/green/red.
// - Slow float of 8 to 12 seconds with 6px travel, disabled under prefers-reduced-motion.
// - At most 3 matching line icons in one stroke style at 10% opacity.

function CoffeeTumblerIcon({ className = '' }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Davara bowl */}
      <path d="M8 28 C8 37, 40 37, 40 28 L38 24 H10 Z" />
      {/* Tumbler glass */}
      <path d="M15 10 H33 L31 30 H17 Z" />
      <line x1="14" y1="10" x2="34" y2="10" />
      <line x1="16" y1="16" x2="32" y2="16" strokeDasharray="1 2" />
      {/* Steam lines */}
      <path d="M22 6 C21 4, 23 3, 22 1" />
      <path d="M26 6 C25 4, 27 3, 26 1" />
    </svg>
  );
}

function DosaIcon({ className = '' }) {
  return (
    <svg
      viewBox="0 0 54 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <ellipse cx="27" cy="28" rx="23" ry="12" />
      <path d="M10 24 L38 14 C42 13, 45 16, 43 19 L16 30 C12 31, 9 28, 10 24 Z" />
      <circle cx="37" cy="31" r="3.5" />
      <circle cx="28" cy="33" r="3" />
    </svg>
  );
}

function AutoRickshawIcon({ className = '' }) {
  return (
    <svg
      viewBox="0 0 56 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M10 26 L14 14 C16 11, 22 10, 36 10 C44 10, 48 13, 49 18 L50 28" />
      <path d="M8 26 H50 L48 34 H10 Z" />
      <path d="M38 12 L46 22 H34 L32 12 Z" />
      <circle cx="44" cy="36" r="4.5" />
      <circle cx="16" cy="36" r="4.5" />
      <line x1="50" y1="26" x2="53" y2="26" />
    </svg>
  );
}

// Fixed slots in LEFT and RIGHT gutters only (never in the center column).
// Slots 1-2 & 5-6 appear on tablet (md:flex) and desktop.
// Slots 3-4 & 7-8 appear on desktop only (hidden lg:flex).
// Phones show none (hidden md:flex).
const GUTTER_CHIPS = [
  // --- Left Gutter ---
  {
    id: 'chip-l1',
    side: 'left',
    text: 'ಏನ್ ಮಚ್ಚಾ?',
    dot: 'red',
    style: {
      left: 'clamp(10px, 1.8vw, 36px)',
      top: '92px',
      transform: 'rotate(-0.8deg)',
    },
    animClass: 'ksl-chip-float-1',
    breakpointClass: 'hidden md:inline-flex',
  },
  {
    id: 'chip-l2',
    side: 'left',
    text: 'ಮೀಟರ್ ಹಾಕಿ!',
    dot: 'caramel',
    style: {
      left: 'clamp(12px, 2.2vw, 44px)',
      top: '216px',
      transform: 'rotate(1.2deg)',
    },
    animClass: 'ksl-chip-float-2',
    breakpointClass: 'hidden md:inline-flex',
  },
  {
    id: 'chip-l3',
    side: 'left',
    text: 'ಫಿಲ್ಟರ್ ಕಾಫಿ ಬಾಸ್!',
    dot: 'caramel',
    style: {
      left: 'clamp(10px, 1.8vw, 36px)',
      top: '328px',
      transform: 'rotate(-1.2deg)',
    },
    animClass: 'ksl-chip-float-3',
    breakpointClass: 'hidden lg:inline-flex',
  },
  {
    id: 'chip-l4',
    side: 'left',
    text: 'ದೋಸೆ ತಿನ್ನೋಣ ಬಾ!',
    dot: 'green',
    style: {
      left: 'clamp(14px, 2.4vw, 48px)',
      top: '440px',
      transform: 'rotate(1.0deg)',
    },
    animClass: 'ksl-chip-float-4',
    breakpointClass: 'hidden lg:inline-flex',
  },

  // --- Right Gutter ---
  {
    id: 'chip-r1',
    side: 'right',
    text: 'ಸಂಜೆ ಸಿಗೋಣ!',
    dot: 'green',
    style: {
      right: 'clamp(6px, 1.2vw, 24px)',
      top: '96px',
      transform: 'rotate(1.1deg)',
    },
    animClass: 'ksl-chip-float-2',
    breakpointClass: 'hidden md:inline-flex',
  },
  {
    id: 'chip-r2',
    side: 'right',
    text: 'ಕೆಎಸ್‌ಎಲ್ ಲೇಔಟ್!',
    dot: 'caramel',
    style: {
      right: 'clamp(6px, 1.2vw, 24px)',
      top: '220px',
      transform: 'rotate(-1.3deg)',
    },
    animClass: 'ksl-chip-float-1',
    breakpointClass: 'hidden md:inline-flex',
  },
  {
    id: 'chip-r3',
    side: 'right',
    text: 'ಸ್ವಲ್ಪ ಅಡ್ಜಸ್ಟ್ ಮಾಡ್ಕೊಳ್ಳಿ!',
    dot: 'red',
    style: {
      right: 'clamp(8px, 1.4vw, 28px)',
      top: '332px',
      transform: 'rotate(0.7deg)',
    },
    animClass: 'ksl-chip-float-4',
    breakpointClass: 'hidden lg:inline-flex',
  },
  {
    id: 'chip-r4',
    side: 'right',
    text: 'ಬಾ ಗುರು, ಕಾಫಿ ಕುಡಿಯೋಣ',
    dot: 'green',
    style: {
      right: 'clamp(8px, 1.4vw, 28px)',
      top: '444px',
      transform: 'rotate(-1.0deg)',
    },
    animClass: 'ksl-chip-float-3',
    breakpointClass: 'hidden lg:inline-flex',
  },
];

function DotIndicator({ color }) {
  if (color === 'green') {
    return <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[var(--accent-green)]" aria-hidden="true" />;
  }
  if (color === 'red') {
    return <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[var(--accent-red)]" aria-hidden="true" />;
  }
  return <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[var(--primary)]" aria-hidden="true" />;
}

export default function DesktopBengaluruDoodles({ isLandingRoute }) {
  if (!isLandingRoute) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="filter-coffee-background"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* 1. Soft radial glows (caramel ~8% top-right, cardamom green ~6% bottom-left) */}
      <div
        className="absolute -top-20 right-[-10%] w-[580px] h-[580px] rounded-full pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(217, 142, 74, 0.08) 0%, transparent 68%)',
        }}
      />
      <div
        className="absolute top-[280px] left-[-12%] w-[540px] h-[540px] rounded-full pointer-events-none"
        style={{
          background: 'radial-gradient(circle, var(--accent-green-glow, rgba(95, 163, 123, 0.06)) 0%, transparent 68%)',
        }}
      />

      {/* 2. Very faint repeating dotted/diamond pattern (4% to 6% opacity) */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.05]"
        style={{
          backgroundImage: 'radial-gradient(var(--text) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* 3. Matching line icons in gutters (at most 3, single stroke style, 10% opacity) */}
      <div className="hidden xl:block absolute left-[3.5%] top-[510px] pointer-events-none">
        <CoffeeTumblerIcon className="w-12 h-12 text-[var(--primary)] opacity-10" />
      </div>
      <div className="hidden xl:block absolute right-[4%] top-[148px] pointer-events-none">
        <DosaIcon className="w-14 h-12 text-[var(--primary)] opacity-10" />
      </div>
      <div className="hidden xl:block absolute right-[3.5%] top-[510px] pointer-events-none">
        <AutoRickshawIcon className="w-14 h-12 text-[var(--primary)] opacity-10" />
      </div>

      {/* 4. Floating Kannada chips: strictly in LEFT and RIGHT gutters, never in center */}
      {GUTTER_CHIPS.map((chip) => (
        <span
          key={chip.id}
          style={chip.style}
          className={`absolute ${chip.breakpointClass} ${chip.animClass} items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/70 backdrop-blur-[6px] shadow-sm text-[var(--text)] font-kannada text-[15px] leading-[1.6] pointer-events-none select-none transition-transform will-change-transform`}
        >
          <DotIndicator color={chip.dot} />
          <span>{chip.text}</span>
        </span>
      ))}
    </div>
  );
}
