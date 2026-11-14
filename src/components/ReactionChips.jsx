import { memo } from 'react';
import { aggregateReactions } from '../lib/reactionHelpers';

function ReactionChipsComponent({
  reactions,
  currentUserId,
  onOpenDetails,
  isMine = false,
}) {
  const { summary, totalCount, myEmoji, topEmojis } = aggregateReactions(
    reactions,
    currentUserId
  );

  if (totalCount === 0 || topEmojis.length === 0) {
    return null;
  }

  const hasReacted = Boolean(myEmoji);

  return (
    <div
      className={`-mt-2.5 z-10 flex ${
        isMine ? 'justify-end pr-2' : 'justify-start pl-2'
      }`}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenDetails?.();
        }}
        aria-label={`${totalCount} reactions: ${topEmojis.join(' ')}. Tap to view details.`}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs transition-all shadow-xs cursor-pointer select-none active:scale-95 ${
          hasReacted
            ? 'bg-[var(--ksl-surface)] border-1.5 border-[var(--ksl-accent)] text-[var(--ksl-text-primary)] ring-2 ring-[var(--ksl-accent)]/20 font-bold'
            : 'bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-[var(--ksl-text-secondary)] hover:border-[var(--ksl-border-strong)]'
        }`}
      >
        <span className="flex items-center -space-x-1 text-xs">
          {topEmojis.map((emoji, idx) => (
            <span key={idx} className="inline-block transform hover:scale-110 transition-transform">
              {emoji}
            </span>
          ))}
        </span>

        {totalCount > 1 ? (
          <span className="text-[11px] font-bold text-[var(--ksl-text-primary)] ksl-num ml-0.5">
            {totalCount}
          </span>
        ) : null}
      </button>
    </div>
  );
}

export default memo(ReactionChipsComponent);

