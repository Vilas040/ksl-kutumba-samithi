export default function Tabs({
  items,
  activeId,
  onChange,
  ariaLabel = 'Sections',
  className = '',
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-2 overflow-x-auto no-scrollbar p-1.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] max-w-full ${className}`}
    >
      {items.map(({ id, label, count = null, icon: Icon }) => {
        const active = activeId === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              active
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                : 'text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface)]/80 hover:text-[var(--ksl-text-primary)]'
            }`}
          >
            {Icon ? <Icon className="w-5 h-5 shrink-0" aria-hidden="true" /> : null}
            <span>{label}</span>
            {count !== null && count !== undefined ? (
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ksl-num ${
                  active
                    ? 'bg-[var(--ksl-on-accent)] text-[var(--ksl-accent-text)]'
                    : 'bg-[var(--ksl-surface)] text-[var(--ksl-text-secondary)]'
                }`}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

