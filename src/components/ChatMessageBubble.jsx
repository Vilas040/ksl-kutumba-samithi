import { useState } from 'react';
import { AlertCircle, Clock, Image as ImageIcon, ImageOff, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import Avatar from './Avatar';
import SaalaChatCard from './SaalaChatCard';
import PostShareChatCard from './PostShareChatCard';
import { getButtonClasses } from './ui';
import { formatChatMessageTime } from '../lib/chatHelpers';

function ChatImage({ mediaUrl, message, onOpenImage, onMediaLoad }) {
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  const aspectRatio =
    message.media_w && message.media_h
      ? `${message.media_w} / ${message.media_h}`
      : '4 / 3';

  return (
    <div
      className="relative w-full max-w-[240px] sm:max-w-[280px] rounded-xl overflow-hidden bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)]/50 shadow-sm"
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
    </div>
  );
}

function ChatVideo({ mediaUrl, message, onMediaLoad }) {
  const aspectRatio =
    message.media_w && message.media_h
      ? `${message.media_w} / ${message.media_h}`
      : '16 / 9';

  return (
    <div
      className="relative w-full max-w-[260px] sm:max-w-[300px] rounded-xl overflow-hidden bg-[var(--ksl-video-bg)] border border-[var(--ksl-border)]/50 shadow-sm"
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
    </div>
  );
}

export default function ChatMessageBubble({
  message,
  currentUserId,
  isMine,
  isGroup,
  showSenderHeader,
  senderName,
  senderAvatarUrl,
  stickerUrl,
  mediaUrl,
  saalaCard,
  postShareCard,
  onLendSaala,
  onOpenImage,
  onRequestDelete,
  onRetryFailed,
  onDismissFailed,
  onOpenSenderProfile,
  onMediaLoad,
}) {
  const isDeleted = Boolean(message.deleted_at);
  const isExpired =
    !isDeleted &&
    Boolean(message.media_expired) &&
    (message.kind === 'image' || message.kind === 'video');

  const timeLabel = formatChatMessageTime(message.created_at);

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
      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} min-w-0`}>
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

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} items-end gap-2 min-w-0`}>
      {isMine && !message._status ? (
        <button
          type="button"
          onClick={() => onRequestDelete(message)}
          aria-label="Delete message"
          title="Delete message"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-muted)] hover:text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] transition-colors shrink-0 cursor-pointer"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      ) : null}

      <div
        className={`max-w-[82%] sm:max-w-[72%] min-w-0 flex flex-col ${
          isMine ? 'items-end' : 'items-start'
        } gap-1`}
      >
        {!isMine && isGroup && showSenderHeader ? (
          <button
            type="button"
            onClick={() => onOpenSenderProfile?.(message.sender_id, senderName, senderAvatarUrl)}
            className="flex items-center gap-1.5 px-1 max-w-full min-w-0 hover:opacity-80 transition-opacity cursor-pointer text-left"
          >
            <Avatar src={senderAvatarUrl} name={senderName} sizeClass="w-5 h-5 text-[10px]" />
            <span className="text-[11px] font-bold text-[var(--ksl-text-muted)] hover:text-[var(--ksl-accent-text)] transition-colors truncate">
              {senderName}
            </span>
          </button>
        ) : null}

        {message.kind === 'sticker' ? (
          <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} gap-1 min-w-0 bg-transparent`}>
            <div className="p-0.5 bg-transparent">
              {stickerUrl ? (
                <img
                  src={stickerUrl}
                  alt={message.sticker_label || 'Sticker'}
                  loading="lazy"
                  onLoad={() => onMediaLoad?.()}
                  className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                />
              ) : (
                <div className="w-28 h-28 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] flex items-center justify-center text-xs text-[var(--ksl-text-muted)]">
                  Sticker
                </div>
              )}
            </div>
            {timeLabel && !message._status ? (
              <span className="px-2 py-0.5 rounded-full bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-[10px] font-semibold text-[var(--ksl-text-muted)] ksl-num">
                {timeLabel}
              </span>
            ) : null}
          </div>
        ) : (
          <div
            className={`rounded-2xl px-3.5 py-2.5 shadow-ksl-sm min-w-0 max-w-full ${
              isMine
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] rounded-br-md'
                : 'bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] rounded-bl-md'
            }`}
          >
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
                />
              </div>
            ) : message.kind === 'video' ? (
              <div className="space-y-1.5 min-w-0">
                <ChatVideo
                  mediaUrl={mediaUrl}
                  message={message}
                  onMediaLoad={onMediaLoad}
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
    </div>
  );
}

