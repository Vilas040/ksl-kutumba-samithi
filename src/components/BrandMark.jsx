export default function BrandMark({ sizeClass = 'w-9 h-9' }) {
  return (
    <div
      className={`${sizeClass} shrink-0 rounded-xl bg-gradient-to-br from-[#E86A33] to-[#D97706] text-[#FFFBF5] flex items-center justify-center shadow-sm ring-1 ring-black/5 aspect-square`}
      aria-hidden="true"
    >
      <span className="font-extrabold tracking-tight text-xs leading-none">
        KSL
      </span>
    </div>
  );
}

