import { useEffect } from 'react';
import { X, CornerUpLeft, Image as ImageIcon } from 'lucide-react';

/**
 * ReplyBar shown immediately above the chat input composer when a message is selected for reply.
 * Features:
 * - Left accent bar (Filter coffee accent token)
 * - "Replying to <name>" with 2-line clamped preview
 * - Optional media thumbnail for photo replies
 * - 44px accessible touch target for cancel button
 * - Keyboard accessible (Esc key cancels)
 */
export default function ReplyBar({
  replyTarget,
  onCancel,
  currentUserId,
  nicknames = {},
  inputRef,
}) {
  useEffect(() => {
    if (!replyTarget) return;

    // Focus input on mount without jarring jumps
    if (inputRef?.current) {
      inputRef.current.focus();
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [replyTarget, onCancel, inputRef]);

  if (!replyTarget) return null;

  const isMe = currentUserId && replyTarget.sender_id === currentUserId;
  let senderName = isMe ? 'You' : 'KSL Member';
  if (!isMe) {
    const nick = replyTarget.sender_id ? nicknames[replyTarget.sender_id] : null;
    if (nick) {
      senderName = nick;
    } else if (replyTarget.reply_sender_name) {
      senderName = replyTarget.reply_sender_name;
    } else if (replyTarget.sender?.display_name) {
      senderName = replyTarget.sender.display_name;
    } else if (replyTarget.display_name) {
      senderName = replyTarget.display_name;
    }
  }

  const kind = replyTarget.kind || 'text';
  let previewText = (replyTarget.body || '').trim();
  if (kind === 'image') previewText = 'Photo';
  else if (kind === 'video') previewText = 'Video';
  else if (kind === 'sticker') previewText = 'Sticker';
  else if (kind === 'post_share') previewText = replyTarget.body || 'Shared post';

  const thumbnail = replyTarget._thumbnailUrl || replyTarget.media_url || null;

  return (
    <div
      role="region"
      aria-label="Replying to message preview"
      className="flex items-center justify-between gap-3 px-3.5 py-2 border-t border-[var(--ksl-border)] bg-[var(--ksl-surface)]/95 backdrop-blur-md transition-all duration-200 select-none animate-in fade-in"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {/* Left vertical accent bar */}
        <div className="w-1 self-stretch rounded-full bg-[var(--ksl-accent)] shrink-0" aria-hidden="true" />

        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ksl-accent-text)]">
            <CornerUpLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{`Replying to ${senderName}`}</span>
          </div>

          <p className="text-xs text-[var(--ksl-text-muted)] line-clamp-2 mt-0.5 break-words [overflow-wrap:anywhere] leading-snug">
            {previewText || 'Message'}
          </p>
        </div>

        {/* Thumbnail if photo reply */}
        {kind === 'image' ? (
          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] flex items-center justify-center">
            {thumbnail ? (
              <img src={thumbnail} alt="Replying photo thumbnail" className="w-full h-full object-cover" />
            ) : (
              <ImageIcon className="w-4 h-4 text-[var(--ksl-text-muted)]" />
            )}
          </div>
        ) : null}
      </div>

      {/* 44px Touch target Cancel button */}
      <button
        type="button"
        onClick={onCancel}
        aria-label="Cancel reply"
        className="w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-accent)]"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
