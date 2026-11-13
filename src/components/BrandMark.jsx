export default function BrandMark({ sizeClass = 'w-9 h-9' }) {
  return (
    <div
      className={`${sizeClass} shrink-0 rounded-xl flex items-center justify-center shadow-ksl-sm ring-1 ring-[var(--ksl-border)] aspect-square overflow-hidden bg-[#140D0A]`}
      aria-hidden="true"
    >
      <img
        src="/icons/icon.svg"
        alt="KSL Kutumba Samithi"
        className="w-full h-full object-contain"
        loading="eager"
        decoding="sync"
        width="48"
        height="48"
      />
    </div>
  );
}
