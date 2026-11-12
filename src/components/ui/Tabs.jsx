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
      className={`flex items-center gap-2 overflow-x-auto no-scrollbar p-1.5 rounded-2xl bg-[var(--ksl-surface-subtle)] border border-[var(--ksl-border)] max-w-full ${className}`}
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
            className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-150 cursor-pointer ${
              active
                ? 'bg-[var(--ksl-saffron)] text-white shadow-ksl-sm'
                : 'text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface)]/80 hover:text-[var(--ksl-text)]'
            }`}
          >
            {Icon ? <Icon className="w-4 h-4 shrink-0" aria-hidden="true" /> : null}
            <span>{label}</span>
            {count !== null && count !== undefined ? (
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full font-extrabold ksl-num ${
                  active
                    ? 'bg-white text-[#9b3408]'
                    : 'bg-[var(--ksl-surface)] text-[var(--ksl-text-muted)]'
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

