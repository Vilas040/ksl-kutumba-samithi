export default function FeatureCard({ icon: Icon, title, description, accentBg, accentText, tag }) {
  return (
    <article className="min-w-0 rounded-2xl bg-white/90 border border-[#EADFD2] p-5 shadow-xs hover:shadow-md transition-shadow flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${accentBg} ${accentText}`}
          aria-hidden="true"
        >
          <Icon className="w-5 h-5" />
        </div>
        {tag ? (
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#F7EFE4] text-[#7A5438] truncate">
            {tag}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 space-y-1.5">
        <h3 className="text-lg font-bold text-[#231B15] leading-snug break-words">
          {title}
        </h3>
        <p className="text-sm text-[#5C4B3E] leading-relaxed break-words">
          {description}
        </p>
      </div>
    </article>
  );
}

