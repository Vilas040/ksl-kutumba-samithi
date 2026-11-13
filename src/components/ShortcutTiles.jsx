import { Link } from 'react-router-dom';
import { useSettleWaitingCount } from '../hooks/useSettleWaitingCount';
import { useSaalaWaitingCount } from '../hooks/useSaalaWaitingCount';
import { getHomeShortcutTiles } from '../lib/navConfig';

export default function ShortcutTiles({ role }) {
  const { waitingCount } = useSettleWaitingCount();
  const { saalaWaitingCount } = useSaalaWaitingCount();

  const tiles = getHomeShortcutTiles({
    role,
    badges: {
      settle: waitingCount,
      saala: saalaWaitingCount,
    },
  });

  if (!tiles || tiles.length === 0) {
    return null;
  }

  const n = tiles.length;
  const isSingleRowDesktop = n <= 2;
  const row1Count = isSingleRowDesktop ? n : Math.ceil(n / 2);
  const desktopRow1 = tiles.slice(0, row1Count);
  const desktopRow2 = isSingleRowDesktop ? [] : tiles.slice(row1Count);

  return (
    <section
      aria-label="Quick shortcuts"
      className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto px-4 sm:px-0"
    >
      {/* Mobile 3-per-row grid (< 768px / md:hidden) */}
      <div className="grid grid-cols-3 md:hidden gap-2.5 min-[390px]:gap-3">
        {tiles.map((tile, index) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.to}
              to={tile.to}
              style={{
                aspectRatio: '1 / 0.95',
                animationDelay: `${index * 40}ms`,
              }}
              className="ksl-tile-entrance relative flex flex-col items-center justify-center p-2 rounded-[18px] bg-[var(--surface)] hover:bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--primary)]/40 transition-all duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] text-center group cursor-pointer shadow-sm min-h-[96px] min-w-0"
            >
              {tile.badgeCount > 0 ? (
                <span
                  aria-label={`${tile.badgeCount} payments waiting for confirmation`}
                  className="ksl-num absolute top-2 right-2 min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[10px] font-bold inline-flex items-center justify-center leading-none shadow-sm z-10"
                >
                  {tile.badgeCount > 99 ? '99+' : tile.badgeCount}
                </span>
              ) : null}

              {/* 44px rounded icon tile */}
              <div className="w-11 h-11 rounded-[14px] bg-[var(--primary)]/14 border border-[var(--primary)]/20 flex items-center justify-center shrink-0 mb-1.5 text-[var(--primary)] group-hover:scale-105 transition-transform duration-150">
                <Icon className="w-6 h-6 stroke-[1.9]" aria-hidden="true" />
              </div>

              {/* Label */}
              <span className="text-[12px] min-[360px]:text-[13px] sm:text-sm font-semibold leading-[1.25] text-[var(--text)] line-clamp-2 text-balance px-0.5 break-words">
                {tile.label}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Desktop 2-row layout (>= 768px / hidden md:flex) */}
      <div className="hidden md:flex md:flex-col md:gap-3 w-full">
        <div className="flex gap-3 w-full">
          {desktopRow1.map((tile, index) => {
            const Icon = tile.icon;
            return (
              <Link
                key={tile.to}
                to={tile.to}
                style={{
                  animationDelay: `${index * 40}ms`,
                }}
                className="ksl-tile-entrance relative flex flex-col items-center justify-center p-2.5 rounded-[18px] bg-[var(--surface)] hover:bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--primary)]/40 transition-all duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] text-center group cursor-pointer shadow-sm min-w-0 flex-1 basis-0 h-[124px]"
              >
                {tile.badgeCount > 0 ? (
                  <span
                    aria-label={`${tile.badgeCount} payments waiting for confirmation`}
                    className="ksl-num absolute top-2 right-2 min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[10px] font-bold inline-flex items-center justify-center leading-none shadow-sm z-10"
                  >
                    {tile.badgeCount > 99 ? '99+' : tile.badgeCount}
                  </span>
                ) : null}

                {/* 44px rounded icon tile */}
                <div className="w-11 h-11 rounded-[14px] bg-[var(--primary)]/14 border border-[var(--primary)]/20 flex items-center justify-center shrink-0 mb-1.5 text-[var(--primary)] group-hover:scale-105 transition-transform duration-150">
                  <Icon className="w-6 h-6 stroke-[1.9]" aria-hidden="true" />
                </div>

                {/* Label */}
                <span className="text-sm font-semibold leading-[1.25] text-[var(--text)] line-clamp-2 text-balance px-0.5 break-words">
                  {tile.label}
                </span>
              </Link>
            );
          })}
        </div>

        {desktopRow2.length > 0 ? (
          <div className="flex gap-3 w-full">
            {desktopRow2.map((tile, index) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.to}
                  to={tile.to}
                  style={{
                    animationDelay: `${(row1Count + index) * 40}ms`,
                  }}
                  className="ksl-tile-entrance relative flex flex-col items-center justify-center p-2.5 rounded-[18px] bg-[var(--surface)] hover:bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--primary)]/40 transition-all duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] text-center group cursor-pointer shadow-sm min-w-0 flex-1 basis-0 h-[124px]"
                >
                  {tile.badgeCount > 0 ? (
                    <span
                      aria-label={`${tile.badgeCount} payments waiting for confirmation`}
                      className="ksl-num absolute top-2 right-2 min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[10px] font-bold inline-flex items-center justify-center leading-none shadow-sm z-10"
                    >
                      {tile.badgeCount > 99 ? '99+' : tile.badgeCount}
                    </span>
                  ) : null}

                  {/* 44px rounded icon tile */}
                  <div className="w-11 h-11 rounded-[14px] bg-[var(--primary)]/14 border border-[var(--primary)]/20 flex items-center justify-center shrink-0 mb-1.5 text-[var(--primary)] group-hover:scale-105 transition-transform duration-150">
                    <Icon className="w-6 h-6 stroke-[1.9]" aria-hidden="true" />
                  </div>

                  {/* Label */}
                  <span className="text-sm font-semibold leading-[1.25] text-[var(--text)] line-clamp-2 text-balance px-0.5 break-words">
                    {tile.label}
                  </span>
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}
