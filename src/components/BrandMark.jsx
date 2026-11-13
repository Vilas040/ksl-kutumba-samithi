export default function BrandMark({ sizeClass = 'w-9 h-9' }) {
  return (
    <div
      className={`${sizeClass} shrink-0 rounded-xl bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] flex items-center justify-center shadow-ksl-sm ring-1 ring-[var(--ksl-border)] aspect-square overflow-hidden`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" rx="10" fill="none" />
        <path
          d="M8 10 C15 6 25 6 32 10"
          stroke="var(--ksl-on-accent)"
          strokeOpacity="0.4"
          strokeWidth="1.75"
          strokeLinecap="round"
          fill="none"
        />
        <text
          x="20"
          y="25.5"
          textAnchor="middle"
          fill="var(--ksl-on-accent)"
          fontSize="12.5"
          fontWeight="800"
          fontFamily="Wix Madefor Display, Wix Madefor Text, system-ui, sans-serif"
          letterSpacing="-0.5"
        >
          KSL
        </text>
      </svg>
    </div>
  );
}
