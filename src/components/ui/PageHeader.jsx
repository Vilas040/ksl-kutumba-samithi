import Badge from './Badge';

export default function PageHeader({
  kicker,
  kickerIcon: KickerIcon = null,
  kickerVariant = 'saffron',
  title,
  subtitle,
  actions = null,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3.5 min-w-0">
      <div className="space-y-1.5 min-w-0">
        {kicker ? (
          <Badge variant={kickerVariant} icon={KickerIcon}>
            {kicker}
          </Badge>
        ) : null}
        <h1 className="text-[clamp(1.45rem,4vw,2rem)] font-semibold text-[var(--ksl-text-primary)] tracking-[-0.01em] leading-tight break-words">
          {title}
        </h1>
        {subtitle ? (
          <p className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
            {subtitle}
          </p>
        ) : null}
      </div>

      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </div>
  );
}
