import { useEffect, useMemo, useRef } from 'react';

// Playful Bengaluru darshini snacks, autos & funny Kannada floating doodles.
// Randomly scattered across the entire desktop viewport behind translucent glass plates,
// flying away smoothly on mouse hover and dashing apart so doodles never overlap each other.

function ChaiGlassSvg() {
  return (
    <svg viewBox="0 0 96 108" className="w-16 xl:w-18 h-18 xl:h-22 drop-shadow-sm" aria-hidden="true">
      <path
        d="M32 24 C29 15, 38 11, 34 4 M48 22 C45 13, 54 9, 50 2 M64 24 C61 15, 70 11, 66 4"
        fill="none"
        stroke="var(--ksl-warn-text)"
        strokeWidth="3"
        strokeLinecap="round"
        className="ksl-steam"
      />
      <path
        d="M26 34 H70 L63 88 C62.5 92, 59 95, 55 95 H41 C37 95, 33.5 92, 33 88 Z"
        fill="#d97706"
        fillOpacity="0.9"
        stroke="var(--ksl-border-strong)"
        strokeWidth="2.5"
      />
      <path d="M27.5 42 H68.5 L66.5 56 H29.5 Z" fill="#fef3c7" fillOpacity="0.88" />
      <ellipse cx="48" cy="34" rx="22" ry="5" fill="#fde68a" />
      <path
        d="M36 62 L39 86"
        stroke="#ffffff"
        strokeOpacity="0.45"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DosePlateSvg() {
  return (
    <svg viewBox="0 0 132 104" className="w-22 xl:w-26 h-18 xl:h-20 drop-shadow-sm" aria-hidden="true">
      <ellipse
        cx="66"
        cy="60"
        rx="58"
        ry="34"
        fill="var(--ksl-surface-muted)"
        stroke="var(--ksl-border-strong)"
        strokeWidth="2.5"
      />
      <ellipse cx="66" cy="59" rx="48" ry="27" fill="var(--ksl-surface)" fillOpacity="0.72" />
      <path
        d="M28 66 L78 30 C84 26, 94 34, 90 42 L68 74 C60 82, 32 76, 28 66 Z"
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth="2"
      />
      <path
        d="M42 64 L78 38 M50 68 L82 44"
        stroke="#fef3c7"
        strokeOpacity="0.65"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="96" cy="64" r="11" fill="#ecfdf5" stroke="#0f766e" strokeWidth="2" />
      <circle cx="96" cy="64" r="6" fill="#d1fae5" />
      <circle cx="76" cy="74" r="10" fill="#ea580c" stroke="#9a3412" strokeWidth="2" />
    </svg>
  );
}

function IdliPlateSvg() {
  return (
    <svg viewBox="0 0 132 104" className="w-22 xl:w-26 h-18 xl:h-20 drop-shadow-sm" aria-hidden="true">
      <ellipse
        cx="66"
        cy="56"
        rx="58"
        ry="35"
        fill="#15803d"
        fillOpacity="0.24"
        stroke="var(--ksl-border-strong)"
        strokeWidth="2.5"
      />
      <ellipse
        cx="66"
        cy="56"
        rx="50"
        ry="29"
        fill="var(--ksl-surface)"
        fillOpacity="0.82"
        stroke="#22c55e"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <ellipse cx="46" cy="52" rx="17" ry="14" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
      <ellipse cx="64" cy="42" rx="16" ry="13" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
      <circle cx="88" cy="58" r="14" fill="#d97706" stroke="#92400e" strokeWidth="2" />
      <circle cx="88" cy="58" r="5" fill="var(--ksl-surface)" />
      <circle cx="54" cy="72" r="9.5" fill="#fef3c7" stroke="#b45309" strokeWidth="1.8" />
      <circle cx="34" cy="68" r="8.5" fill="#f97316" stroke="#9a3412" strokeWidth="1.8" />
    </svg>
  );
}

function DavaraKaapiSvg() {
  return (
    <svg viewBox="0 0 104 96" className="w-18 xl:w-20 h-16 xl:h-18 drop-shadow-sm" aria-hidden="true">
      <path
        d="M42 20 C39 12, 47 8, 43 2 M58 18 C55 10, 63 6, 59 1"
        fill="none"
        stroke="var(--ksl-accent-text)"
        strokeWidth="2.8"
        strokeLinecap="round"
        className="ksl-steam"
      />
      <path d="M36 28 H68 L64 62 H40 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
      <ellipse cx="52" cy="28" rx="16" ry="4" fill="#fde68a" />
      <path d="M28 56 H76 C74 78, 30 78, 28 56 Z" fill="#fbbf24" stroke="#b45309" strokeWidth="2" />
    </svg>
  );
}

function AutoRickshawSvg() {
  return (
    <svg viewBox="0 0 128 96" className="w-22 xl:w-26 h-16 xl:h-20 drop-shadow-sm" aria-hidden="true">
      <path
        d="M32 24 C34 14, 84 14, 92 26 L98 46 H26 L32 24 Z"
        fill="#1e293b"
        stroke="var(--ksl-border-strong)"
        strokeWidth="2"
      />
      <path d="M24 46 H104 L108 66 H20 Z" fill="#facc15" stroke="#a16207" strokeWidth="2" />
      <path d="M20 58 H108 L106 72 H22 Z" fill="#16a34a" stroke="#14532d" strokeWidth="2" />
      <rect x="44" y="28" width="24" height="16" rx="4" fill="#bae6fd" fillOpacity="0.85" />
      <circle cx="105" cy="54" r="5" fill="#fef08a" stroke="#a16207" strokeWidth="1.5" />
      <circle cx="38" cy="74" r="10" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
      <circle cx="38" cy="74" r="4" fill="#e2e8f0" />
      <circle cx="90" cy="74" r="10" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
      <circle cx="90" cy="74" r="4" fill="#e2e8f0" />
    </svg>
  );
}

function ElaneerSvg() {
  return (
    <svg viewBox="0 0 92 104" className="w-15 xl:w-18 h-18 xl:h-20 drop-shadow-sm" aria-hidden="true">
      <path
        d="M46 42 V16 L66 8"
        fill="none"
        stroke="#f43f5e"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="46" cy="64" rx="28" ry="30" fill="#16a34a" stroke="#14532d" strokeWidth="2.5" />
      <ellipse cx="46" cy="44" rx="18" ry="7" fill="#fef3c7" stroke="#15803d" strokeWidth="2" />
      <circle cx="46" cy="44" r="5" fill="#78350f" />
      <path
        d="M27 56 Q31 76 42 84"
        fill="none"
        stroke="#86efac"
        strokeOpacity="0.45"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function BajjiPlateSvg() {
  return (
    <svg viewBox="0 0 120 96" className="w-20 xl:w-24 h-16 xl:h-18 drop-shadow-sm" aria-hidden="true">
      <ellipse
        cx="60"
        cy="62"
        rx="52"
        ry="24"
        fill="var(--ksl-surface-muted)"
        stroke="var(--ksl-border-strong)"
        strokeWidth="2.5"
      />
      <ellipse cx="40" cy="54" rx="18" ry="9" transform="rotate(-18 40 54)" fill="#ea580c" stroke="#9a3412" strokeWidth="2" />
      <ellipse cx="64" cy="48" rx="19" ry="9.5" transform="rotate(12 64 48)" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
      <ellipse cx="56" cy="62" rx="17" ry="8.5" transform="rotate(-6 56 62)" fill="#d97706" stroke="#92400e" strokeWidth="2" />
      <circle cx="88" cy="62" r="9" fill="#22c55e" stroke="#15803d" strokeWidth="1.8" />
    </svg>
  );
}

function BisiBondaSvg() {
  return (
    <svg viewBox="0 0 116 96" className="w-20 xl:w-22 h-16 xl:h-18 drop-shadow-sm" aria-hidden="true">
      <ellipse
        cx="58"
        cy="60"
        rx="48"
        ry="26"
        fill="var(--ksl-surface)"
        stroke="var(--ksl-border-strong)"
        strokeWidth="2.5"
      />
      <circle cx="42" cy="54" r="13" fill="#d97706" stroke="#92400e" strokeWidth="2" />
      <circle cx="64" cy="46" r="13" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
      <circle cx="68" cy="64" r="12" fill="#b45309" stroke="#78350f" strokeWidth="2" />
      <circle cx="38" cy="49" r="3" fill="#fef3c7" fillOpacity="0.55" />
    </svg>
  );
}

function ChaiKettleSvg() {
  return (
    <svg viewBox="0 0 108 100" className="w-18 xl:w-20 h-16 xl:h-18 drop-shadow-sm" aria-hidden="true">
      <path
        d="M52 22 C49 14, 58 10, 54 3 M66 24 C63 16, 72 12, 68 5"
        fill="none"
        stroke="var(--ksl-warn-text)"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="ksl-steam"
      />
      <path d="M36 42 C20 42, 20 72, 36 72" fill="none" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
      <path d="M74 60 L94 42" fill="none" stroke="#94a3b8" strokeWidth="6" strokeLinecap="round" />
      <path d="M36 40 H74 L80 82 H30 Z" fill="#cbd5e1" stroke="#475569" strokeWidth="2.5" />
      <ellipse cx="55" cy="38" rx="19" ry="5" fill="#64748b" />
      <circle cx="55" cy="32" r="4" fill="#334155" />
    </svg>
  );
}

function ChowChowBathSvg() {
  return (
    <svg viewBox="0 0 116 96" className="w-20 xl:w-22 h-16 xl:h-18 drop-shadow-sm" aria-hidden="true">
      <ellipse
        cx="58"
        cy="60"
        rx="48"
        ry="25"
        fill="var(--ksl-surface-muted)"
        stroke="var(--ksl-border-strong)"
        strokeWidth="2.5"
      />
      <circle cx="42" cy="56" r="16" fill="#f97316" stroke="#c2410c" strokeWidth="2" />
      <circle cx="72" cy="56" r="16" fill="#facc15" stroke="#ca8a04" strokeWidth="2" />
      <circle cx="42" cy="53" r="3" fill="#fef3c7" />
      <circle cx="58" cy="70" r="7" fill="#ecfdf5" stroke="#0f766e" strokeWidth="1.5" />
    </svg>
  );
}

function KannadaBubble({ text, tone = 'accent' }) {
  const toneClasses = {
    accent:
      'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)]/35 text-[var(--ksl-accent-text)]',
    warn:
      'bg-[var(--ksl-warn-soft)] border-amber-500/35 text-[var(--ksl-warn-text)]',
    teal:
      'bg-[var(--ksl-success-soft)] border-emerald-500/35 text-[var(--ksl-success)]',
    surface:
      'bg-[var(--ksl-surface)]/92 border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)]',
  };

  return (
    <span
      lang="kn"
      className={`inline-block rounded-2xl border px-3 py-1.5 xl:px-3.5 xl:py-2 text-[11px] xl:text-[13px] font-bold shadow-ksl-sm whitespace-nowrap ${
        toneClasses[tone] || toneClasses.surface
      }`}
    >
      {text}
    </span>
  );
}

const DOODLE_CATALOG = [
  { id: 'chai-1', kind: 'svg', svg: 'chai', baseTilt: -5 },
  { id: 'phrase-1', kind: 'text', text: 'ಏನ್ ಮಚ್ಚಾ?', tone: 'warn', baseTilt: -6 },
  { id: 'phrase-2', kind: 'text', text: '5 ನಿಮಿಷದಲ್ಲಿ ಬರ್ತೀನಿ!', tone: 'teal', baseTilt: 4 },
  { id: 'dose-1', kind: 'svg', svg: 'dose', baseTilt: 6 },
  { id: 'phrase-3', kind: 'text', text: 'ದೋಸೆ ತಿನ್ನೋಣ ಬಾ!', tone: 'surface', baseTilt: -4 },
  { id: 'idli-1', kind: 'svg', svg: 'idli', baseTilt: -5 },
  { id: 'phrase-4', kind: 'text', text: 'ವನ್ ಬೈ ಟೂ!', tone: 'accent', baseTilt: 7 },
  { id: 'phrase-5', kind: 'text', text: 'ಬಾ ಗುರು, ಕಾಫಿ ಕುಡಿಯೋಣ', tone: 'teal', baseTilt: -3 },
  { id: 'auto-1', kind: 'svg', svg: 'auto', baseTilt: -4 },
  { id: 'phrase-6', kind: 'text', text: 'ಮೀಟರ್ ಹಾಕಿ!', tone: 'warn', baseTilt: 5 },
  { id: 'elaneer-1', kind: 'svg', svg: 'elaneer', baseTilt: 8 },
  { id: 'phrase-7', kind: 'text', text: 'ಬಿಲ್ ಸ್ಪ್ಲಿಟ್ ಮಾಡೋಣ್ವಾ?', tone: 'surface', baseTilt: -3 },
  { id: 'davara-1', kind: 'svg', svg: 'davara', baseTilt: -6 },
  { id: 'phrase-8', kind: 'text', text: 'ಸಕ್ಕತ್ತಾಗಿದೆ ಗುರು!', tone: 'accent', baseTilt: 4 },
  { id: 'bajji-1', kind: 'svg', svg: 'bajji', baseTilt: 5 },
  { id: 'phrase-9', kind: 'text', text: 'ಫುಲ್ ಮೀಲ್ಸ್ ಗುರು!', tone: 'accent', baseTilt: 3 },
  { id: 'kettle-1', kind: 'svg', svg: 'kettle', baseTilt: -7 },
  { id: 'phrase-10', kind: 'text', text: 'ಕಾಫಿ ಟೈಮ್!', tone: 'teal', baseTilt: -6 },
  { id: 'bonda-1', kind: 'svg', svg: 'bonda', baseTilt: 4 },
  { id: 'phrase-11', kind: 'text', text: 'ಬಿಂದಾಸ್ ಆಗಿರಿ', tone: 'surface', baseTilt: -4 },
  { id: 'chow-1', kind: 'svg', svg: 'chow', baseTilt: -5 },
  { id: 'phrase-12', kind: 'text', text: 'ಸ್ವಲ್ಪ ಅಡ್ಜಸ್ಟ್ ಮಾಡ್ಕೊಳ್ಳಿ!', tone: 'warn', baseTilt: 3 },
  { id: 'phrase-13', kind: 'text', text: 'ನಮ್ಮ KSL!', tone: 'warn', baseTilt: 7 },
  { id: 'phrase-14', kind: 'text', text: 'ಟ್ರಾಫಿಕ್ ಸಿಕ್ಕಾಪಟ್ಟೆ!', tone: 'teal', baseTilt: -3 },
  { id: 'phrase-15', kind: 'text', text: 'ಸಂಜೆ ಸಿಗೋಣ!', tone: 'surface', baseTilt: -5 },
  { id: 'phrase-16', kind: 'text', text: 'ಎಲ್ಲಿದ್ದೀಯಾ ಮಚ್ಚಾ?', tone: 'accent', baseTilt: 4 },
  { id: 'chai-2', kind: 'svg', svg: 'chai', baseTilt: 7 },
  { id: 'phrase-17', kind: 'text', text: 'ಫಿಲ್ಟರ್ ಕಾಫಿ ಬಾಸ್!', tone: 'warn', baseTilt: -5 },
  { id: 'auto-2', kind: 'svg', svg: 'auto', baseTilt: 5 },
  { id: 'phrase-18', kind: 'text', text: 'ಪಿಕ್-ಅಪ್ ಮಾಡ್ಲಾ?', tone: 'teal', baseTilt: 6 },
  { id: 'dose-2', kind: 'svg', svg: 'dose', baseTilt: -7 },
  { id: 'phrase-19', kind: 'text', text: 'ಹಾಡು ಹಾಕು ಗುರು!', tone: 'surface', baseTilt: 4 },
  { id: 'elaneer-2', kind: 'svg', svg: 'elaneer', baseTilt: -6 },
  { id: 'phrase-20', kind: 'text', text: 'ಕೂಲ್ ಆಗಿರಿ ಗುರು!', tone: 'accent', baseTilt: -3 },
  { id: 'idli-2', kind: 'svg', svg: 'idli', baseTilt: 6 },
  { id: 'phrase-21', kind: 'text', text: 'ಕೆಎಸ್‌ಎಲ್ ಲೇಔಟ್!', tone: 'warn', baseTilt: 5 },
];

const SVG_MAP = {
  chai: ChaiGlassSvg,
  dose: DosePlateSvg,
  idli: IdliPlateSvg,
  davara: DavaraKaapiSvg,
  auto: AutoRickshawSvg,
  elaneer: ElaneerSvg,
  bajji: BajjiPlateSvg,
  bonda: BisiBondaSvg,
  kettle: ChaiKettleSvg,
  chow: ChowChowBathSvg,
};

function renderDoodleContent(item) {
  if (item.kind === 'svg') {
    const SvgComp = SVG_MAP[item.svg] || ChaiGlassSvg;
    return <SvgComp />;
  }
  return <KannadaBubble text={item.text} tone={item.tone} />;
}

// Stratified 6x6 random permutation across 100% of the canvas so there is never a bald spot
function createRandomizedSlots(items) {
  const cols = 6;
  const rows = 6;
  const cellIndices = Array.from({ length: cols * rows }, (_, idx) => idx);
  for (let i = cellIndices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = cellIndices[i];
    cellIndices[i] = cellIndices[j];
    cellIndices[j] = tmp;
  }

  return items.map((item, idx) => {
    const cell = cellIndices[idx % cellIndices.length];
    const col = cell % cols;
    const row = Math.floor(cell / cols);
    const nx = (col + 0.24 + Math.random() * 0.52) / cols;
    const ny = (row + 0.24 + Math.random() * 0.52) / rows;
    return {
      ...item,
      nx: Math.max(0.05, Math.min(0.95, nx)),
      ny: Math.max(0.06, Math.min(0.94, ny)),
      phaseX: Math.random() * Math.PI * 2,
      phaseY: Math.random() * Math.PI * 2,
      speedX: 0.45 + Math.random() * 0.45,
      speedY: 0.4 + Math.random() * 0.45,
    };
  });
}

export default function DesktopBengaluruDoodles({ isLandingRoute = true }) {
  const containerRef = useRef(null);
  const itemRefs = useRef([]);
  const measureFnRef = useRef(null);

  const slots = useMemo(() => createRandomizedSlots(DOODLE_CATALOG), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const reducedMotion = Boolean(mq?.matches);

    const pointer = { active: false, x: -9999, y: -9999 };

    // Live simulation state per doodle
    const bodies = slots.map((slot, i) => ({
      el: itemRefs.current[i] || null,
      hw: 48,
      hh: 24,
      homeX: 0,
      homeY: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      tilt: slot.baseTilt,
    }));

    let boxW = 0;
    let boxH = 0;

    function measureBounds(snapToHome = false) {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const bigResize = boxW > 0 && (Math.abs(rect.width - boxW) > 60 || Math.abs(rect.height - boxH) > 60);
      boxW = rect.width;
      boxH = rect.height;

      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        const el = itemRefs.current[i];
        b.el = el;
        if (!el) continue;
        const w = el.offsetWidth || 96;
        const h = el.offsetHeight || 48;
        // Rotated & pop-scaled envelope (covers up to +-20deg dash tilt + 1.07x pop)
        b.hw = (w * 0.96 + h * 0.36) * 0.54;
        b.hh = (h * 0.96 + w * 0.36) * 0.54;

        const padX = b.hw + 12;
        const padY = b.hh + 12;
        const hx = Math.max(padX, Math.min(boxW - padX, slots[i].nx * boxW));
        const hy = Math.max(padY, Math.min(boxH - padY, slots[i].ny * boxH));
        b.homeX = hx;
        b.homeY = hy;

        if (snapToHome || bigResize || (b.x === 0 && b.y === 0)) {
          b.x = hx;
          b.y = hy;
          b.vx = 0;
          b.vy = 0;
        }
      }

      // Run initial relaxation passes so zero pairs ever start overlapping (zero doodle-over-doodle)
      resolvePairCollisions(12, true);
      applyDomTransforms(0);
    }

    function resolvePairCollisions(iterations, alsoAdjustHome = false) {
      if (boxW <= 0 || boxH <= 0) return;
      const gapX = 16;
      const gapY = 16;

      for (let iter = 0; iter < iterations; iter += 1) {
        for (let i = 0; i < bodies.length; i += 1) {
          const a = bodies[i];
          if (!a.el) continue;

          for (let j = i + 1; j < bodies.length; j += 1) {
            const b = bodies[j];
            if (!b.el) continue;

            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const reqX = a.hw + b.hw + gapX;
            const reqY = a.hh + b.hh + gapY;
            const ovX = reqX - Math.abs(dx);
            const ovY = reqY - Math.abs(dy);

            if (ovX > 0 && ovY > 0) {
              // Push apart cleanly along least-penetration axis so they dash around cleanly
              let pushX = 0;
              let pushY = 0;
              if (ovX < ovY) {
                const sign = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
                pushX = sign * (ovX * 0.54);
              } else {
                const sign = dy === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dy);
                pushY = sign * (ovY * 0.54);
              }

              a.x += pushX;
              a.y += pushY;
              b.x -= pushX;
              b.y -= pushY;

              if (alsoAdjustHome) {
                a.homeX += pushX * 0.65;
                a.homeY += pushY * 0.65;
                b.homeX -= pushX * 0.65;
                b.homeY -= pushY * 0.65;
              } else {
                // Transfer gentle dash impulse so colliding doodles bounce apart smoothly
                a.vx += pushX * 9;
                a.vy += pushY * 9;
                b.vx -= pushX * 9;
                b.vy -= pushY * 9;
              }
            }
          }

          // Clamp inside viewport bounds so no doodle escapes offscreen
          const minX = a.hw + 10;
          const maxX = Math.max(minX, boxW - a.hw - 10);
          const minY = a.hh + 10;
          const maxY = Math.max(minY, boxH - a.hh - 10);
          a.x = Math.max(minX, Math.min(maxX, a.x));
          a.y = Math.max(minY, Math.min(maxY, a.y));
          if (alsoAdjustHome) {
            a.homeX = Math.max(minX, Math.min(maxX, a.homeX));
            a.homeY = Math.max(minY, Math.min(maxY, a.homeY));
          }
        }
      }
    }

    function applyDomTransforms(timeSec) {
      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        if (!b.el) continue;
        const speedMag = Math.hypot(b.vx, b.vy);
        const targetTilt =
          slots[i].baseTilt +
          Math.max(-18, Math.min(18, b.vx * 0.025)) +
          (reducedMotion ? 0 : Math.sin(timeSec * 0.7 + slots[i].phaseX) * 2.5);
        b.tilt += (targetTilt - b.tilt) * 0.16;
        const popScale = speedMag > 80 ? 1.07 : 1;

        b.el.style.transform = `translate3d(${(b.x - b.hw).toFixed(1)}px, ${(b.y - b.hh).toFixed(
          1
        )}px, 0) rotate(${b.tilt.toFixed(1)}deg) scale(${popScale})`;
      }
    }

    function handlePointerMove(e) {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) {
        pointer.active = false;
        return;
      }
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    }

    function handlePointerLeave() {
      pointer.active = false;
    }

    function handleResize() {
      measureBounds(false);
    }
    measureFnRef.current = handleResize;

    let ro = null;
    if (typeof window.ResizeObserver === 'function') {
      ro = new window.ResizeObserver(() => measureBounds(false));
      ro.observe(container);
    }

    measureBounds(true);

    if (reducedMotion) {
      window.addEventListener('resize', handleResize);
      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', handleResize);
      };
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerLeave);
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    function tick(now) {
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const elapsed = (now - startTs) / 1000;

      if (boxW > 0 && boxH > 0) {
        const repelRadius = 158;
        const springK = 14;
        const damping = Math.exp(-6.2 * dt);

        for (let i = 0; i < bodies.length; i += 1) {
          const b = bodies[i];
          if (!b.el) continue;

          // Subtle ambient float target around each balanced stratified home anchor
          const driftX = Math.sin(elapsed * slots[i].speedX + slots[i].phaseX) * 10;
          const driftY = Math.cos(elapsed * slots[i].speedY + slots[i].phaseY) * 9;
          const targetX = b.homeX + driftX;
          const targetY = b.homeY + driftY;

          let ax = (targetX - b.x) * springK;
          let ay = (targetY - b.y) * springK;

          // Fly off & dash out of the cursor's path on hover
          if (pointer.active) {
            const dx = b.x - pointer.x;
            const dy = b.y - pointer.y;
            const effectiveR = repelRadius + b.hw * 0.45;
            const dist = Math.hypot(dx, dy);

            if (dist < effectiveR) {
              const norm = Math.max(0.001, dist);
              const nx = dist < 1 ? Math.cos(i * 1.7) : dx / norm;
              const ny = dist < 1 ? Math.sin(i * 1.7) : dy / norm;
              const closeness = (effectiveR - dist) / effectiveR;
              const dashAccel = Math.pow(closeness, 1.15) * 4600;
              ax += nx * dashAccel;
              ay += ny * dashAccel;
            }
          }

          b.vx = (b.vx + ax * dt) * damping;
          b.vy = (b.vy + ay * dt) * damping;

          // Cap peak velocity cleanly so dashes feel crisp, never teleporting offscreen
          const speed = Math.hypot(b.vx, b.vy);
          if (speed > 1350) {
            b.vx = (b.vx / speed) * 1350;
            b.vy = (b.vy / speed) * 1350;
          }

          b.x += b.vx * dt;
          b.y += b.vy * dt;
        }

        // Prevent doodles from ever overlapping each other
        resolvePairCollisions(6, false);
        applyDomTransforms(elapsed);
      }

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);

    return () => {
      ro?.disconnect();
      measureFnRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
    };
  }, [slots]);

  useEffect(() => {
    measureFnRef.current?.();
  }, [isLandingRoute]);

  const boundsClass = isLandingRoute
    ? 'inset-0 top-14 opacity-100'
    : 'inset-0 top-14 md:left-[15.5rem] lg:left-[17rem] opacity-70';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`hidden lg:block fixed z-0 pointer-events-none overflow-hidden select-none ${boundsClass}`}
    >
      {slots.map((item, idx) => (
        <div
          key={item.id}
          ref={(el) => {
            itemRefs.current[idx] = el;
          }}
          data-doodle-id={item.id}
          className="ksl-doodle-item absolute left-0 top-0 will-change-transform opacity-80"
        >
          {renderDoodleContent(item)}
        </div>
      ))}
    </div>
  );
}
