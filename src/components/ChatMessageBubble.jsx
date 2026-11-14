import { useState, useRef, memo } from 'react';
import {
  AlertCircle,
  Clock,
  Image as ImageIcon,
  ImageOff,
  Loader2,
  RefreshCw,
  Trash2,
  CornerUpLeft,
  Smile,
} from 'lucide-react';
import Avatar from './Avatar';
import SaalaChatCard from './SaalaChatCard';
import PostShareChatCard from './PostShareChatCard';
import ReactionChips from './ReactionChips';
import MediaActionStack from './MediaActionStack';
import { getButtonClasses } from './ui';
import { formatChatMessageTime } from '../lib/chatHelpers';
import { buildReplyQuotePreview } from '../lib/swipeToReplyHelpers';

function ChatImage({
  mediaUrl,
  message,
  onOpenImage,
  onMediaLoad,
  onReply,
  onReact,
  onDelete,
  canDelete,
}) {
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  const aspectRatio =
    message.media_w && message.media_h
      ? `${message.media_w} / ${message.media_h}`
      : '4 / 3';

  const renderedHeight =
    message.media_h && message.media_w
      ? Math.round((280 * message.media_h) / message.media_w)
      : 210;

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || (navigator && navigator.maxTouchPoints > 0));

  return (
    <div
      className="relative w-full max-w-[240px] sm:max-w-[280px] rounded-xl overflow-hidden bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)]/50 shadow-sm group/media"
      style={{ aspectRatio }}
    >
      {/* Warm pulsing shimmer placeholder until image loads */}
      {(!loaded || !mediaUrl) && !hasError ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[var(--ksl-surface-muted)] to-[var(--ksl-media-scrim-soft)] animate-pulse text-[var(--ksl-text-muted)]"
        >
          <ImageIcon className="w-6 h-6 opacity-40" />
          <span className="text-[10px] font-medium opacity-60">Loading photo...</span>
        </div>
      ) : null}

      {hasError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center text-xs text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)]">
          <AlertCircle className="w-5 h-5 opacity-70" />
          <span className="text-[11px] font-medium">Failed to load photo</span>
        </div>
      ) : null}

      {mediaUrl && !hasError ? (
        <button
          type="button"
          onClick={() => onOpenImage?.(mediaUrl)}
          aria-label="View full photo"
          className="w-full h-full block cursor-pointer group"
        >
          <img
            src={mediaUrl}
            alt="Shared photo in chat"
            draggable={false}
            loading="lazy"
            decoding="async"
            width={message.media_w || 320}
            height={message.media_h || 240}
            onLoad={() => {
              setLoaded(true);
              onMediaLoad?.();
            }}
            onError={() => {
              setHasError(true);
              onMediaLoad?.();
            }}
            className={`w-full h-full object-cover block transition-all duration-300 ease-out group-hover:scale-[1.02] ${
              loaded ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.98]'
            }`}
          />
        </button>
      ) : null}

      {loaded && !hasError ? (
        <MediaActionStack
          renderedHeightPx={renderedHeight}
          isTouch={isTouchDevice}
          canDelete={canDelete}
          onReply={onReply}
          onReact={onReact}
          onDelete={onDelete}
        />
      ) : null}
    </div>
  );
}

function ChatVideo({
  mediaUrl,
  message,
  onMediaLoad,
  onReply,
  onReact,
  onDelete,
  canDelete,
}) {
  const aspectRatio =
    message.media_w && message.media_h
      ? `${message.media_w} / ${message.media_h}`
      : '16 / 9';

  const renderedHeight =
    message.media_h && message.media_w
      ? Math.round((300 * message.media_h) / message.media_w)
      : 180;

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || (navigator && navigator.maxTouchPoints > 0));

  return (
    <div
      className="relative w-full max-w-[260px] sm:max-w-[300px] rounded-xl overflow-hidden bg-[var(--ksl-video-bg)] border border-[var(--ksl-border)]/50 shadow-sm group/media"
      style={{ aspectRatio }}
    >
      {mediaUrl ? (
        <video
          controls
          preload="metadata"
          playsInline
          src={mediaUrl}
          onLoadedMetadata={() => onMediaLoad?.()}
          className="w-full h-full object-contain rounded-xl bg-[var(--ksl-video-bg)]"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs text-[var(--ksl-text-muted)] bg-[var(--ksl-media-scrim-soft)]">
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
          <span>Loading video...</span>
        </div>
      )}

      {mediaUrl ? (
        <MediaActionStack
          renderedHeightPx={renderedHeight}
          isTouch={isTouchDevice}
          canDelete={canDelete}
          onReply={onReply}
          onReact={onReact}
          onDelete={onDelete}
        />
      ) : null}
    </div>
  );
}

function ChatMessageBubbleComponent({
  message,
  currentUserId,
  isMine,
  isGroup,
  showSenderHeader,
  senderName,
  senderAvatarUrl,
  stickerUrl,
  mediaUrl,
  quoteThumbnailUrl,
  saalaCard,
  postShareCard,
  onLendSaala,
  onOpenImage,
  onRequestDelete,
  onRetryFailed,
  onDismissFailed,
  onOpenSenderProfile,
  onMediaLoad,
  onJumpToMessage,
  nicknames = {},
  // Reactions and desktop reply actions
  onReply,
  onTriggerReactionBar,
  onOpenReactionDetails,
  isOverlayOpen = false,
}) {
  const bubbleRef = useRef(null);
  const touchTimerRef = useRef(null);
  const touchStartPosRef = useRef({ x: 0, y: 0 });
  const [isLifting, setIsLifting] = useState(false);

  const isDeleted = Boolean(message.deleted_at);
  const isExpired =
    !isDeleted &&
    Boolean(message.media_expired) &&
    (message.kind === 'image' || message.kind === 'video');

  const isMedia =
    message.kind === 'image' || message.kind === 'video' || message.kind === 'sticker';
  const isActionable =
    !isDeleted &&
    message.kind !== 'system' &&
    message.kind !== 'saala_card' &&
    !message._status;

  const timeLabel = formatChatMessageTime(message.created_at);

  const hasReply = Boolean(message.reply_to_message_id);
  const quote = hasReply
    ? buildReplyQuotePreview(
        {
          ...message,
          _thumbnailUrl: quoteThumbnailUrl,
        },
        currentUserId,
        nicknames
      )
    : null;

  // Trigger floating reaction bar
  const triggerReactionBar = () => {
    if (!bubbleRef.current) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(10);
      }
    } catch {}
    setIsLifting(true);
    setTimeout(() => setIsLifting(false), 200);
    const rect = bubbleRef.current.getBoundingClientRect();
    onTriggerReactionBar?.(message, rect);
  };

  // Long-press handling on non-media messages
  const handleTouchStart = (e) => {
    if (isMedia || !isActionable) return;
    if (e.touches && e.touches.length > 1) {
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
      return;
    }
    const touch = e.touches ? e.touches[0] : e;
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };

    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    touchTimerRef.current = setTimeout(() => {
      triggerReactionBar();
    }, 450);
  };

  const handleTouchMove = (e) => {
    if (!touchTimerRef.current) return;
    const touch = e.touches ? e.touches[0] : e;
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    if (dx > 8 || dy > 8) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  };

  const handleTouchEnd = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  };

  const handleContextMenu = (e) => {
    if (isMedia || !isActionable) return;
    e.preventDefault();
    triggerReactionBar();
  };

  const handleKeyDown = (e) => {
    if (isMedia || !isActionable) return;
    if (e.key === 'Enter' || e.key === 'ContextMenu') {
      e.preventDefault();
      triggerReactionBar();
    }
  };

  const renderQuoteBlock = () => {
    if (!quote) return null;

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (quote.id) onJumpToMessage?.(quote.id);
        }}
        aria-label={quote.isDeleted ? 'Original message deleted' : `Jump to message from ${quote.senderName}`}
        className={`mb-2 w-full text-left rounded-xl p-2 flex items-center justify-between gap-2.5 transition-all hover:opacity-90 active:scale-[0.99] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 select-none ${
          isMine
            ? 'bg-black/15 border-l-[3.5px] border-l-[var(--ksl-on-accent)] text-[var(--ksl-on-accent)]'
            : 'bg-[var(--ksl-surface-muted)] border-l-[3.5px] border-l-[var(--ksl-accent)] text-[var(--ksl-text-primary)] border border-y-[var(--ksl-border)]/40 border-r-[var(--ksl-border)]/40'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div
            className={`text-[11px] font-bold truncate flex items-center gap-1 ${
              isMine ? 'text-[var(--ksl-on-accent)]' : 'text-[var(--ksl-accent-text)]'
            }`}
          >
            <CornerUpLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{quote.senderName}</span>
          </div>
          <div
            className={`text-xs line-clamp-2 mt-0.5 break-words [overflow-wrap:anywhere] leading-snug ${
              quote.isDeleted
                ? 'italic opacity-70'
                : isMine
                ? 'text-[var(--ksl-on-accent)]/85'
                : 'text-[var(--ksl-text-muted)]'
            }`}
          >
            {quote.previewText}
          </div>
        </div>

        {quote.kind === 'image' && !quote.isDeleted ? (
          <div className="w-9 h-9 rounded-md overflow-hidden shrink-0 bg-black/10 border border-black/10 flex items-center justify-center">
            {quoteThumbnailUrl || quote.thumbnailUrl ? (
              <img
                src={quoteThumbnailUrl || quote.thumbnailUrl}
                alt="Quoted photo thumbnail"
                draggable={false}
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 opacity-60" />
            )}
          </div>
        ) : null}
      </button>
    );
  };

  if (message.kind === 'system' && !isDeleted) {
    return (
      <div className="flex justify-center py-1 min-w-0">
        <div
          role="note"
          className="max-w-[92%] sm:max-w-[80%] px-3.5 py-1.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] text-center text-xs font-semibold text-[var(--ksl-text-secondary)] break-words"
        >
          <span>{message.body}</span>
          {timeLabel ? (
            <span className="ml-2 text-[10px] font-medium text-[var(--ksl-text-muted)] ksl-num">
              {timeLabel}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  if (message.kind === 'saala_card' && !isDeleted) {
    return (
      <div className="flex justify-center py-1.5 min-w-0">
        <SaalaChatCard
          card={saalaCard}
          currentUserId={currentUserId}
          timeLabel={timeLabel}
          onLendClick={onLendSaala}
        />
      </div>
    );
  }

  if (message.kind === 'post_share' && !isDeleted) {
    return (
      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} min-w-0 group`}>
        <div className="flex items-end gap-2 max-w-[82%] sm:max-w-[72%] min-w-0">
          <PostShareChatCard
            message={message}
            postCard={postShareCard}
            isMine={isMine}
            timeLabel={timeLabel}
            senderName={senderName}
            senderAvatarUrl={senderAvatarUrl}
            showSenderHeader={!isMine && isGroup && showSenderHeader}
            onRequestDelete={isMine ? () => onRequestDelete(message) : undefined}
          />
        </div>
      </div>
    );
  }

  if (isDeleted) {
    return (
      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} min-w-0`}>
        <div className="max-w-[82%] sm:max-w-[70%] min-w-0 space-y-1">
          {!isMine && isGroup && showSenderHeader ? (
            <div className="flex items-center gap-1.5 px-1">
              <Avatar src={senderAvatarUrl} name={senderName} sizeClass="w-5 h-5 text-[10px]" />
              <span className="text-[11px] font-bold text-[var(--ksl-text-muted)] truncate">
                {senderName}
              </span>
            </div>
          ) : null}
          <div className="px-3.5 py-2 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] text-xs italic text-[var(--ksl-text-secondary)] break-words">
            This message was deleted
            {timeLabel ? (
              <span className="ml-2 not-italic text-[10px] ksl-num text-[var(--ksl-text-muted)]">
                {timeLabel}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // Desktop Hover Rail (Reply -> React -> Delete)
  const renderDesktopRail = () => {
    if (!isActionable || isMedia || isOverlayOpen) return null;

    return (
      <div
        className={`ksl-fine-pointer-only opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-120 flex flex-col items-center gap-2 mb-1 shrink-0 ${
          isMine ? 'order-first' : 'order-last'
        }`}
        style={{ padding: '4px' }}
      >
        {/* Reply button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onReply?.(message);
          }}
          aria-label="Reply to message"
          title="Reply"
          className="w-10 h-10 rounded-full bg-[var(--ksl-surface)]/90 backdrop-blur-xs border border-[var(--ksl-border)] text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface)] shadow-md flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-accent)] active:scale-90"
        >
          <CornerUpLeft className="w-4 h-4" />
        </button>

        {/* React smiley button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerReactionBar();
          }}
          aria-label="React to message"
          title="React"
          className="w-10 h-10 rounded-full bg-[var(--ksl-surface)]/90 backdrop-blur-xs border border-[var(--ksl-border)] text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface)] shadow-md flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-accent)] active:scale-90"
        >
          <Smile className="w-4 h-4" />
        </button>

        {/* Delete button (only if mine) */}
        {isMine && !message._status ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestDelete?.(message);
            }}
            aria-label="Delete message"
            title="Delete"
            className="w-10 h-10 rounded-full bg-[var(--ksl-surface)]/90 backdrop-blur-xs border border-[var(--ksl-border)] text-[var(--ksl-text-muted)] hover:text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] shadow-md flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-danger-text)] active:scale-90"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ) : null}
      </div>
    );
  };

  return (
    <div
      className={`flex ${
        isMine ? 'justify-end' : 'justify-start'
      } items-end gap-2 min-w-0 group`}
    >
      {/* Mobile touch Delete button (only shown when fine pointer rail is hidden) */}
      {isMine && !message._status && !isMedia ? (
        <button
          type="button"
          onClick={() => onRequestDelete?.(message)}
          aria-label="Delete message"
          title="Delete message"
          className="sm:hidden min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-muted)] hover:text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] transition-colors shrink-0 cursor-pointer"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      ) : null}

      {/* For my messages, desktop hover rail sits on the left */}
      {isMine ? renderDesktopRail() : null}

      <div
        className={`max-w-[82%] sm:max-w-[72%] min-w-0 flex flex-col ${
          isMine ? 'items-end' : 'items-start'
        } gap-0.5`}
      >
        {!isMine && isGroup && showSenderHeader ? (
          <button
            type="button"
            onClick={() => onOpenSenderProfile?.(message.sender_id, senderName, senderAvatarUrl)}
            className="flex items-center gap-1.5 px-1 max-w-full min-w-0 hover:opacity-80 transition-opacity cursor-pointer text-left mb-0.5"
          >
            <Avatar src={senderAvatarUrl} name={senderName} sizeClass="w-5 h-5 text-[10px]" />
            <span className="text-[11px] font-bold text-[var(--ksl-text-muted)] hover:text-[var(--ksl-accent-text)] transition-colors truncate">
              {senderName}
            </span>
          </button>
        ) : null}

        {message.kind === 'sticker' ? (
          <div
            ref={bubbleRef}
            className={`flex flex-col ${
              isMine ? 'items-end' : 'items-start'
            } gap-1 min-w-0 bg-transparent relative group/media`}
          >
            {quote ? (
              <div className="w-full max-w-[240px] sm:max-w-[280px]">
                {renderQuoteBlock()}
              </div>
            ) : null}
            <div className="p-0.5 bg-transparent relative">
              {stickerUrl ? (
                <img
                  src={stickerUrl}
                  alt={message.sticker_label || 'Sticker'}
                  draggable={false}
                  loading="lazy"
                  onLoad={() => onMediaLoad?.()}
                  className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                />
              ) : (
                <div className="w-28 h-28 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] flex items-center justify-center text-xs text-[var(--ksl-text-muted)]">
                  Sticker
                </div>
              )}

              <MediaActionStack
                renderedHeightPx={128}
                isTouch={
                  typeof window !== 'undefined' &&
                  ('ontouchstart' in window || (navigator && navigator.maxTouchPoints > 0))
                }
                canDelete={isMine && !message._status}
                onReply={() => onReply?.(message)}
                onReact={() => triggerReactionBar()}
                onDelete={() => onRequestDelete?.(message)}
              />
            </div>
            {timeLabel && !message._status ? (
              <span className="px-2 py-0.5 rounded-full bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-[10px] font-semibold text-[var(--ksl-text-muted)] ksl-num">
                {timeLabel}
              </span>
            ) : null}
          </div>
        ) : (
          <div
            ref={bubbleRef}
            tabIndex={isActionable && !isMedia ? 0 : undefined}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onContextMenu={handleContextMenu}
            onKeyDown={handleKeyDown}
            style={{
              transition: 'transform 150ms ease',
              transform: isLifting ? 'scale(1.02)' : 'none',
            }}
            className={`rounded-2xl px-3.5 py-2.5 shadow-ksl-sm min-w-0 max-w-full relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-accent)] ${
              !isMedia ? 'ksl-chat-bubble-touch' : ''
            } ${
              isMine
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] rounded-br-md'
                : 'bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] rounded-bl-md'
            }`}
          >
            {renderQuoteBlock()}
            {message.kind === 'text' ? (
              <p className="text-sm sm:text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                {message.body}
              </p>
            ) : isExpired ? (
              <div
                className={`rounded-xl border border-dashed p-3 flex items-start gap-2 text-xs ${
                  isMine
                    ? 'border-[var(--ksl-on-media)]/50 bg-[var(--ksl-media-scrim-soft)] text-[var(--ksl-on-media)]'
                    : 'border-[var(--ksl-border-strong)] bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)]'
                }`}
              >
                <ImageOff className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="break-words">
                  {message.kind === 'video' ? 'Video' : 'Photo'} expired (chat media is deleted after 30 days)
                </span>
              </div>
            ) : message.kind === 'image' ? (
              <div className="space-y-1.5 min-w-0">
                <ChatImage
                  mediaUrl={mediaUrl}
                  message={message}
                  onOpenImage={onOpenImage}
                  onMediaLoad={onMediaLoad}
                  onReply={() => onReply?.(message)}
                  onReact={() => triggerReactionBar()}
                  onDelete={() => onRequestDelete?.(message)}
                  canDelete={isMine && !message._status}
                />
              </div>
            ) : message.kind === 'video' ? (
              <div className="space-y-1.5 min-w-0">
                <ChatVideo
                  mediaUrl={mediaUrl}
                  message={message}
                  onMediaLoad={onMediaLoad}
                  onReply={() => onReply?.(message)}
                  onReact={() => triggerReactionBar()}
                  onDelete={() => onRequestDelete?.(message)}
                  canDelete={isMine && !message._status}
                />
              </div>
            ) : null}

            {timeLabel && !message._status ? (
              <div
                className={`mt-1 flex items-center justify-end gap-1 text-[10px] ksl-num ${
                  isMine ? 'text-[var(--ksl-on-media)]' : 'text-[var(--ksl-text-muted)]'
                }`}
              >
                <span>{timeLabel}</span>
              </div>
            ) : null}
          </div>
        )}

        {/* Reaction Chip rendered below bubble */}
        <ReactionChips
          reactions={message.reactions}
          currentUserId={currentUserId}
          isMine={isMine}
          onOpenDetails={() => onOpenReactionDetails?.(message)}
        />

        {message._status === 'sending' ? (
          <div className="flex items-center gap-1 text-[11px] text-[var(--ksl-text-muted)] px-1">
            <Clock className="w-3 h-3" aria-hidden="true" />
            <span>Sending...</span>
          </div>
        ) : null}

        {message._status === 'failed' ? (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onRetryFailed(message)}
              className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Failed, tap to retry</span>
            </button>
            <button
              type="button"
              onClick={() => onDismissFailed(message._localId)}
              aria-label="Discard failed message"
              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
            >
              Cancel
            </button>
          </div>
        ) : null}

        {message._status === 'failed' && message._error ? (
          <p className="text-[11px] text-[var(--ksl-danger-text)] flex items-center gap-1 px-1 break-words max-w-full">
            <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{message._error}</span>
          </p>
        ) : null}
      </div>

      {/* For other people's messages, desktop hover rail sits on the right */}
      {!isMine ? renderDesktopRail() : null}
    </div>
  );
}

export default memo(ChatMessageBubbleComponent);
