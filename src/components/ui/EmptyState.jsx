function Illustration({ type }) {
  if (type === 'photos') {
    return (
      <svg viewBox="0 0 120 96" className="w-24 h-20 mx-auto" aria-hidden="true">
        <rect x="14" y="18" width="92" height="64" rx="14" fill="var(--ksl-surface-subtle)" stroke="var(--ksl-border-strong)" strokeWidth="2.5" />
        <circle cx="42" cy="40" r="8" fill="var(--ksl-saffron-soft)" stroke="var(--ksl-saffron-text)" strokeWidth="2" />
        <path d="M22 72 L48 50 L66 64 L82 48 L98 72 Z" fill="var(--ksl-teal-soft)" stroke="var(--ksl-teal-text)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'ledger') {
    return (
      <svg viewBox="0 0 120 96" className="w-24 h-20 mx-auto" aria-hidden="true">
        <rect x="26" y="12" width="68" height="72" rx="12" fill="var(--ksl-surface-subtle)" stroke="var(--ksl-border-strong)" strokeWidth="2.5" />
        <path d="M42 32 H78 M42 48 H70 M42 64 H62" stroke="var(--ksl-saffron-text)" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="82" cy="64" r="14" fill="var(--ksl-teal-soft)" stroke="var(--ksl-teal-text)" strokeWidth="2.5" />
        <path d="M77 64 L81 68 L88 60" fill="none" stroke="var(--ksl-teal-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'chat') {
    return (
      <svg viewBox="0 0 120 96" className="w-24 h-20 mx-auto" aria-hidden="true">
        <path d="M18 24 C18 17 24 12 31 12 H79 C86 12 92 17 92 24 V48 C92 55 86 60 79 60 H42 L26 70 V60 C21 59 18 54 18 48 Z" fill="var(--ksl-saffron-soft)" stroke="var(--ksl-saffron-text)" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="43" cy="36" r="3.5" fill="var(--ksl-saffron-text)" />
        <circle cx="55" cy="36" r="3.5" fill="var(--ksl-saffron-text)" />
        <circle cx="67" cy="36" r="3.5" fill="var(--ksl-saffron-text)" />
      </svg>
    );
  }
  if (type === 'members') {
    return (
      <svg viewBox="0 0 120 96" className="w-24 h-20 mx-auto" aria-hidden="true">
        <circle cx="46" cy="34" r="12" fill="var(--ksl-saffron-soft)" stroke="var(--ksl-saffron-text)" strokeWidth="2.5" />
        <circle cx="76" cy="38" r="10" fill="var(--ksl-teal-soft)" stroke="var(--ksl-teal-text)" strokeWidth="2.5" />
        <path d="M24 72 C24 58 34 52 46 52 C58 52 68 58 68 72" fill="var(--ksl-surface-subtle)" stroke="var(--ksl-border-strong)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M62 72 C62 61 68 55 76 55 C85 55 92 61 92 72" fill="none" stroke="var(--ksl-teal-text)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    /* Warm Bengaluru filter-kaapi tumbler & davara motif */
    <svg viewBox="0 0 120 96" className="w-24 h-20 mx-auto" aria-hidden="true">
      <path d="M46 18 C44 12 50 10 49 6 M60 18 C58 12 64 10 63 6 M74 18 C72 12 78 10 77 6" fill="none" stroke="var(--ksl-saffron-text)" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M40 28 H80 L75 64 H45 Z" fill="var(--ksl-saffron-soft)" stroke="var(--ksl-saffron-text)" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 64 H88 C86 76 76 80 60 80 C44 80 34 76 32 64 Z" fill="var(--ksl-surface-subtle)" stroke="var(--ksl-border-strong)" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

export default function EmptyState({
  illustration = 'kaapi',
  title,
  description,
  action = null,
  className = '',
}) {
  return (
    <div
      className={`rounded-3xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-sm p-6 sm:p-9 text-center space-y-4 ${className}`}
    >
      <Illustration type={illustration} />
      <div className="space-y-1.5 max-w-sm mx-auto">
        {title ? (
          <h2 className="text-lg font-extrabold text-[var(--ksl-text)] break-words">
            {title}
          </h2>
        ) : null}
        {description ? (
          <p className="text-sm text-[var(--ksl-text-muted)] leading-relaxed break-words">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="pt-1 flex justify-center">{action}</div> : null}
    </div>
  );
}
