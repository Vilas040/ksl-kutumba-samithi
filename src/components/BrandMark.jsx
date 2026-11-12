export default function BrandMark({ sizeClass = 'w-9 h-9' }) {
  return (
    <div
      className={`${sizeClass} shrink-0 rounded-xl bg-[var(--ksl-saffron)] bg-gradient-to-br from-[#C24914] to-[#9E370D] text-white flex items-center justify-center shadow-ksl-sm ring-1 ring-black/10 aspect-square overflow-hidden`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" rx="10" fill="none" />
        <path
          d="M8 10 C15 6 25 6 32 10"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.75"
          strokeLinecap="round"
          fill="none"
        />
        <text
          x="20"
          y="25.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="12.5"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          letterSpacing="-0.5"
        >
          KSL
        </text>
      </svg>
    </div>
  );
}
