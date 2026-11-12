export default function Badge({
  variant = 'neutral',
  icon: Icon = null,
  className = '',
  children,
}) {
  const variants = {
    saffron:
      'bg-[var(--ksl-saffron-soft)] text-[var(--ksl-saffron-text)]',
    saffronSolid:
      'bg-[var(--ksl-saffron)] text-white',
    teal:
      'bg-[var(--ksl-teal-soft)] text-[var(--ksl-teal-text)]',
    tealSolid:
      'bg-[var(--ksl-teal)] text-white',
    warn:
      'bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)]',
    danger:
      'bg-[var(--ksl-danger-soft)] text-[var(--ksl-danger-text)]',
    info:
      'bg-[var(--ksl-info-soft)] text-[var(--ksl-info-text)]',
    neutral:
      'bg-[var(--ksl-surface-subtle)] text-[var(--ksl-text-muted)]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold leading-none ${
        variants[variant] || variants.neutral
      } ${className}`}
    >
      {Icon ? <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}
