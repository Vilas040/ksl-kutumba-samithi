export default function Badge({
  variant = 'neutral',
  icon: Icon = null,
  className = '',
  children,
}) {
  const variants = {
    saffron:
      'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]',
    saffronSolid:
      'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]',
    teal:
      'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]',
    tealSolid:
      'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]',
    warn:
      'bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)]',
    amber:
      'bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)]',
    amberSolid:
      'bg-[var(--ksl-warn)] text-[var(--ksl-on-accent)]',
    danger:
      'bg-[var(--ksl-danger-soft)] text-[var(--ksl-danger-text)]',
    info:
      'bg-[var(--ksl-info-soft)] text-[var(--ksl-info-text)]',
    neutral:
      'bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium leading-none ${
        variants[variant] || variants.neutral
      } ${className}`}
    >
      {Icon ? <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}
