import { useState, useMemo, useEffect } from 'react';
import { X, Trash2, Loader2, Sparkles } from 'lucide-react';
import Avatar from './Avatar';
import { useScrollLock } from '../hooks/useScrollLock';
import { formatChatMessageTime } from '../lib/chatHelpers';

export default function ReactionDetailsSheet({
  isOpen,
  onClose,
  message,
  currentUserId,
  reactionsDetail = [],
  isLoading = false,
  onRemoveMyReaction,
}) {
  useScrollLock(isOpen);

  // Active tab: 'all' or specific emoji e.g. '😂'
  const [activeTab, setActiveTab] = useState('all');

  useEffect(() => {
    if (isOpen) {
      setActiveTab('all');
    }
  }, [isOpen]);

  // Compute unique emoji tabs and counts
  const emojiTabs = useMemo(() => {
    const map = new Map();
    for (const r of reactionsDetail) {
      if (!r.emoji) continue;
      map.set(r.emoji, (map.get(r.emoji) || 0) + 1);
    }
    return Array.from(map.entries()).map(([emoji, count]) => ({
      emoji,
      count,
    }));
  }, [reactionsDetail]);

  const filteredList = useMemo(() => {
    if (activeTab === 'all') return reactionsDetail;
    return reactionsDetail.filter((r) => r.emoji === activeTab);
  }, [reactionsDetail, activeTab]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reaction-details-title"
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-xs transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg mx-auto rounded-t-3xl bg-[var(--ksl-surface)] border-t border-[var(--ksl-border)] shadow-2xl flex flex-col overflow-hidden max-h-[70dvh] min-h-[45dvh] animate-in slide-in-from-bottom duration-250 ease-out"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="w-full pt-3 pb-1 flex justify-center items-center shrink-0">
          <div className="w-12 h-1.5 rounded-full bg-[var(--ksl-border-strong)]/60" />
        </div>

        {/* Header */}
        <div className="px-4 py-2 flex items-center justify-between border-b border-[var(--ksl-border)] shrink-0">
          <div>
            <h2 id="reaction-details-title" className="text-base font-bold text-[var(--ksl-text-primary)]">
              Reactions
            </h2>
            <p className="text-xs text-[var(--ksl-text-muted)]">
              {reactionsDetail.length} {reactionsDetail.length === 1 ? 'reaction' : 'reactions'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close reaction details"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar: All + Emoji tabs */}
        <div className="px-4 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)]/40 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-xs'
                : 'bg-[var(--ksl-surface)] text-[var(--ksl-text-secondary)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)]'
            }`}
          >
            All {reactionsDetail.length}
          </button>

          {emojiTabs.map(({ emoji, count }) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setActiveTab(emoji)}
              className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === emoji
                  ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-xs'
                  : 'bg-[var(--ksl-surface)] text-[var(--ksl-text-primary)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)]'
              }`}
            >
              <span className="text-sm">{emoji}</span>
              <span className="text-[11px] font-bold">{count}</span>
            </button>
          ))}
        </div>

        {/* Reactor List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 divide-y divide-[var(--ksl-border)]/50">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[var(--ksl-text-muted)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent)]" />
              <span>Loading reactions...</span>
            </div>
          ) : filteredList.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--ksl-text-muted)]">
              No reactions yet.
            </div>
          ) : (
            filteredList.map((reactor) => {
              const isMe = currentUserId && reactor.user_id === currentUserId;
              const time = reactor.created_at ? formatChatMessageTime(reactor.created_at) : '';

              return (
                <div
                  key={`${reactor.user_id}-${reactor.emoji}`}
                  className="py-2.5 flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={reactor.avatar_url}
                      name={reactor.display_name}
                      sizeClass="w-9 h-9 text-xs"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[var(--ksl-text-primary)] truncate">
                          {reactor.display_name}
                        </span>
                        {isMe ? (
                          <span className="px-1.5 py-0.2 rounded-md bg-[var(--ksl-accent)]/15 text-[var(--ksl-accent-text)] text-[10px] font-bold">
                            You
                          </span>
                        ) : null}
                      </div>
                      {time ? (
                        <span className="text-[10px] text-[var(--ksl-text-muted)] ksl-num">
                          {time}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-2xl" title={reactor.emoji}>
                      {reactor.emoji}
                    </span>

                    {isMe ? (
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveMyReaction?.(reactor.emoji);
                          onClose();
                        }}
                        className="ml-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] transition-colors cursor-pointer flex items-center gap-1"
                        title="Remove your reaction"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

