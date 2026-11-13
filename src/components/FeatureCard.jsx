export default function FeatureCard({ icon: Icon, title, description, accentBg, accentText, tag }) {
  return (
    <article className="ksl-landing-tile ksl-pressable min-w-0 h-full rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-3.5 flex flex-col gap-2">
      <div className="flex items-center gap-3 min-w-0">
        <span
          className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${accentBg} ${accentText}`}
          aria-hidden="true"
        >
          <Icon className="w-5 h-5" />
        </span>
        <h3 className="min-w-0 flex-1 text-sm sm:text-base font-bold tracking-[-0.01em] text-[var(--ksl-text-primary)] leading-snug break-words">
          {title}
        </h3>
        {tag ? (
          <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)]">
            {tag}
          </span>
        ) : null}
      </div>

      <p className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
        {description}
      </p>
    </article>
  );
}
