export default function Tabs({
  items,
  activeId,
  onChange,
  ariaLabel = 'Sections',
  className = '',
  layout = 'scroll', // 'scroll' | 'grid'
  gridCols = null,
  hideIconsOnMobile = true,
}) {
  const isGrid = layout === 'grid' || Boolean(gridCols);
  const gridClass =
    gridCols === 2
      ? 'grid grid-cols-2'
      : gridCols === 3
      ? 'grid grid-cols-3'
      : 'grid grid-cols-4';

  const shouldHideIconsMobile = isGrid && hideIconsOnMobile;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={
        isGrid
          ? `w-full ${gridClass} gap-1 p-1 sm:p-1.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] ${className}`
          : `flex items-center gap-2 overflow-x-auto no-scrollbar p-1.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] max-w-full ${className}`
      }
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
            className={`min-h-[40px] sm:min-h-[44px] rounded-xl flex items-center justify-center gap-1 text-xs sm:text-sm font-bold transition-colors duration-150 cursor-pointer ${
              isGrid
                ? 'w-full min-w-0 px-1 sm:px-2 py-1.5 sm:py-2 text-[11px] sm:text-xs'
                : 'shrink-0 px-3.5 sm:px-4 py-2 whitespace-nowrap'
            } ${
              active
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                : 'text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface)]/80 hover:text-[var(--ksl-text-primary)]'
            }`}
          >
            {Icon ? (
              <Icon
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  shouldHideIconsMobile ? 'hidden sm:inline-block' : ''
                }`}
                aria-hidden="true"
              />
            ) : null}
            <span className={isGrid ? 'truncate min-w-0 tracking-tight' : ''}>{label}</span>
            {count !== null && count !== undefined ? (
              <span
                className={`min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0 tabular-nums ksl-num ${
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

