import { AlertCircle, Clock, ImageOff, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import Avatar from './Avatar';
import { formatChatMessageTime } from '../lib/chatHelpers';

export default function ChatMessageBubble({
  message,
  isMine,
  isGroup,
  showSenderHeader,
  senderName,
  senderAvatarUrl,
  stickerUrl,
  mediaUrl,
  onOpenImage,
  onRequestDelete,
  onRetryFailed,
  onDismissFailed,
}) {
  const isDeleted = Boolean(message.deleted_at);
  const isExpired =
    !isDeleted &&
    Boolean(message.media_expired) &&
    (message.kind === 'image' || message.kind === 'video');

  const timeLabel = formatChatMessageTime(message.created_at);

  if (isDeleted) {
    return (
      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} min-w-0`}>
        <div className="max-w-[82%] sm:max-w-[70%] min-w-0 space-y-1">
          {!isMine && isGroup && showSenderHeader ? (
            <div className="flex items-center gap-1.5 px-1">
              <Avatar src={senderAvatarUrl} name={senderName} sizeClass="w-5 h-5 text-[10px]" />
              <span className="text-[11px] font-bold text-[#7A5438] truncate">
                {senderName}
              </span>
            </div>
          ) : null}
          <div className="px-3.5 py-2 rounded-2xl bg-[#F4ECE2] border border-[#EADFD2] text-xs italic text-[#7A5438] break-words">
            This message was deleted
            {timeLabel ? (
              <span className="ml-2 not-italic text-[10px] opacity-80">{timeLabel}</span>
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
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#9C8470] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors shrink-0 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      ) : null}

      <div
        className={`max-w-[82%] sm:max-w-[72%] min-w-0 flex flex-col ${
          isMine ? 'items-end' : 'items-start'
        } gap-1`}
      >
        {!isMine && isGroup && showSenderHeader ? (
          <div className="flex items-center gap-1.5 px-1 max-w-full min-w-0">
            <Avatar src={senderAvatarUrl} name={senderName} sizeClass="w-5 h-5 text-[10px]" />
            <span className="text-[11px] font-bold text-[#7A5438] truncate">
              {senderName}
            </span>
          </div>
        ) : null}

        {message.kind === 'sticker' ? (
          <div className="flex flex-col items-end gap-1 min-w-0">
            <div className="p-1">
              {stickerUrl ? (
                <img
                  src={stickerUrl}
                  alt={message.sticker_label || 'Sticker'}
                  loading="lazy"
                  className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                />
              ) : (
                <div className="w-28 h-28 rounded-2xl bg-[#F7EFE4] border border-[#EADFD2] flex items-center justify-center text-xs text-[#7A5438]">
                  Sticker
                </div>
              )}
            </div>
            {timeLabel && !message._status ? (
              <span className="px-2 py-0.5 rounded-full bg-white/80 border border-[#EADFD2] text-[10px] font-medium text-[#7A5438]">
                {timeLabel}
              </span>
            ) : null}
          </div>
        ) : (
          <div
            className={`rounded-2xl px-3.5 py-2.5 shadow-2xs min-w-0 max-w-full ${
              isMine
                ? 'bg-[#E86A33] text-white rounded-br-sm'
                : 'bg-white border border-[#EADFD2] text-[#231B15] rounded-bl-sm'
            }`}
          >
            {message.kind === 'text' ? (
              <p className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                {message.body}
              </p>
            ) : isExpired ? (
              <div
                className={`rounded-xl border border-dashed p-3 flex items-start gap-2 text-xs ${
                  isMine
                    ? 'border-white/50 bg-white/15 text-white'
                    : 'border-[#D8C7B6] bg-[#FFFBF5] text-[#6A5749]'
                }`}
              >
                <ImageOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="break-words">
                  {message.kind === 'video' ? 'Video' : 'Photo'} expired (chat media is deleted after 30 days)
                </span>
              </div>
            ) : message.kind === 'image' ? (
              <div className="space-y-1.5 min-w-0">
                {mediaUrl ? (
                  <button
                    type="button"
                    onClick={() => onOpenImage(mediaUrl)}
                    aria-label="View full photo"
                    className="block rounded-xl overflow-hidden bg-black/5 cursor-pointer min-w-[44px] min-h-[44px]"
                  >
                    <img
                      src={mediaUrl}
                      alt="Shared photo in chat"
                      loading="lazy"
                      width={message.media_w || 320}
                      height={message.media_h || 240}
                      style={{
                        aspectRatio:
                          message.media_w && message.media_h
                            ? `${message.media_w} / ${message.media_h}`
                            : '4 / 3',
                      }}
                      className="w-full max-w-[240px] sm:max-w-[280px] max-h-[300px] object-cover block"
                    />
                  </button>
                ) : (
                  <div className="w-52 h-36 rounded-xl bg-black/10 flex items-center justify-center gap-2 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Loading photo...</span>
                  </div>
                )}
              </div>
            ) : message.kind === 'video' ? (
              <div className="space-y-1.5 min-w-0">
                {mediaUrl ? (
                  <video
                    controls
                    preload="metadata"
                    playsInline
                    src={mediaUrl}
                    className="w-full max-w-[260px] sm:max-w-[300px] max-h-[300px] rounded-xl bg-black"
                  />
                ) : (
                  <div className="w-52 h-36 rounded-xl bg-black/10 flex items-center justify-center gap-2 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Loading video...</span>
                  </div>
                )}
              </div>
            ) : null}

            {timeLabel && !message._status ? (
              <div
                className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                  isMine ? 'text-white/85' : 'text-[#8C7461]'
                }`}
              >
                <span>{timeLabel}</span>
              </div>
            ) : null}
          </div>
        )}

        {message._status === 'sending' ? (
          <div className="flex items-center gap-1 text-[11px] text-[#7A5438] px-1">
            <Clock className="w-3 h-3" aria-hidden="true" />
            <span>Sending...</span>
          </div>
        ) : null}

        {message._status === 'failed' ? (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onRetryFailed(message)}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Failed, tap to retry</span>
            </button>
            <button
              type="button"
              onClick={() => onDismissFailed(message._localId)}
              aria-label="Discard failed message"
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white border border-[#D8C7B6] text-xs font-semibold text-[#5C4B3E] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : null}

        {message._status === 'failed' && message._error ? (
          <p className="text-[11px] text-[#DC2626] flex items-center gap-1 px-1 break-words max-w-full">
            <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{message._error}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

