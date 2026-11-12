export default function FeatureCard({ icon: Icon, title, description, accentBg, accentText, tag }) {
  return (
    <article className="min-w-0 rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-5 shadow-ksl-sm hover:shadow-ksl-md transition-shadow flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${accentBg} ${accentText}`}
          aria-hidden="true"
        >
          <Icon className="w-5 h-5" />
        </div>
        {tag ? (
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[var(--ksl-surface-subtle)] text-[var(--ksl-text-muted)] truncate">
            {tag}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 space-y-1.5">
        <h3 className="text-lg font-extrabold text-[var(--ksl-text)] leading-snug break-words">
          {title}
        </h3>
        <p className="text-sm text-[var(--ksl-text-muted)] leading-relaxed break-words">
          {description}
        </p>
      </div>
    </article>
  );
}
