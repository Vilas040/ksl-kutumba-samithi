import { Link } from 'react-router-dom';
import { Camera, ExternalLink, ImageOff } from 'lucide-react';
import Avatar from './Avatar';

export default function PostShareChatCard({
  message,
  postCard,
  isMine,
  timeLabel,
  senderName,
  senderAvatarUrl,
  showSenderHeader,
  onRequestDelete,
}) {
  const hasNote = Boolean(message?.body?.trim());
  const postMissing = !postCard || !postCard.id;

  const width = postCard?.width || 4;
  const height = postCard?.height || 3;
  const ratio = width && height ? `${width} / ${height}` : '4 / 3';

  // First line of caption
  const firstLineCaption = postCard?.caption
    ? postCard.caption.split('\n')[0].trim()
    : '';

  return (
    <div className={`max-w-[85%] sm:max-w-[75%] min-w-[220px] space-y-1 ${isMine ? 'ml-auto' : 'mr-auto'}`}>
      {/* Sender Header for group chats */}
      {showSenderHeader ? (
        <div className="flex items-center gap-1.5 px-1">
          <Avatar src={senderAvatarUrl} name={senderName} sizeClass="w-5 h-5 text-[10px]" />
          <span className="text-[11px] font-bold text-[var(--muted)] truncate">
            {senderName}
          </span>
        </div>
      ) : null}

      {/* Main Card */}
      <div
        className={`rounded-2xl border overflow-hidden shadow-ksl-sm ${
          isMine
            ? 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--text)]'
            : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text)]'
        }`}
      >
        {/* Optional note above post thumbnail */}
        {hasNote ? (
          <div className="px-3.5 pt-2.5 pb-2 text-sm text-[var(--text)] whitespace-pre-wrap break-words leading-relaxed border-b border-[var(--border)]/60">
            {message.body}
          </div>
        ) : null}

        {postMissing ? (
          /* Post unavailable fallback card */
          <div className="p-4 flex items-center gap-3 bg-[var(--surface-2)]/60 text-xs text-[var(--muted)]">
            <div className="w-9 h-9 rounded-full bg-[var(--border)]/50 flex items-center justify-center shrink-0">
              <ImageOff className="w-4 h-4 text-[var(--muted)]" />
            </div>
            <p className="font-medium">This post is no longer available.</p>
          </div>
        ) : (
          /* Active Post Card */
          <div>
            {/* Thumbnail */}
            <Link
              to={`/posts/${postCard.id}`}
              className="block relative overflow-hidden bg-[var(--surface-2)] group cursor-pointer"
            >
              <div
                style={{
                  aspectRatio: ratio,
                  maxHeight: '220px',
                }}
                className="w-full flex items-center justify-center overflow-hidden"
              >
                {postCard.signedUrl ? (
                  <img
                    src={postCard.signedUrl}
                    alt={postCard.caption || `Photo by ${postCard.author_name}`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                ) : (
                  <div className="w-full h-32 ksl-skeleton flex items-center justify-center">
                    <Camera className="w-5 h-5 text-[var(--muted)] opacity-50" />
                  </div>
                )}
              </div>
            </Link>

            {/* Author & Caption */}
            <div className="p-3 space-y-1.5">
              <div className="flex items-center gap-2">
                <Avatar
                  src={postCard.author_avatar_url}
                  name={postCard.author_name}
                  sizeClass="w-5 h-5 text-[10px]"
                />
                <span className="text-xs font-bold text-[var(--text)] truncate">
                  {postCard.author_name}
                </span>
              </div>

              {firstLineCaption ? (
                <p className="text-xs text-[var(--text-secondary)] line-clamp-1 break-words">
                  {firstLineCaption}
                </p>
              ) : null}

              <div className="pt-1 flex items-center justify-between gap-2 border-t border-[var(--border)]/60">
                <Link
                  to={`/posts/${postCard.id}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
                >
                  <span>View post</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>

                {timeLabel ? (
                  <span className="tabular-nums font-mono text-[10px] text-[var(--muted)]">
                    {timeLabel}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

