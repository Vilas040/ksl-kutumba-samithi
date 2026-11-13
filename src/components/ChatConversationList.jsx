import { useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  MessageSquarePlus,
  Search,
  Users,
} from 'lucide-react';
import Avatar from './Avatar';
import {
  CONTROL_INPUT_CLASSES,
  EmptyState,
  SheetModal,
  getButtonClasses,
} from './ui';
import {
  formatChatError,
  formatChatListTime,
} from '../lib/chatHelpers';
import { formatRoleLabel } from '../lib/authHelpers';
import { resolveDisplayName } from '../lib/nicknameHelpers';
import { supabase } from '../lib/supabase';

function NewDirectChatModal({
  open,
  currentUserId,
  onClose,
  onConversationReady,
}) {
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !supabase) return undefined;
    let active = true;

    async function loadMembers() {
      setLoading(true);
      setError(null);
      setSearch('');
      try {
        const { data, error: fetchErr } = await supabase
          .from('profiles')
          .select('id, display_name, avatar_url, role')
          .in('role', ['member', 'admin'])
          .eq('is_blocked', false)
          .neq('id', currentUserId)
          .order('display_name', { ascending: true });

        if (!active) return;
        if (fetchErr) {
          setError(formatChatError(fetchErr, 'Could not load KSL members.'));
          return;
        }
        setMembers(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!active) return;
        setError(formatChatError(err, 'Could not load KSL members.'));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMembers();
    return () => {
      active = false;
    };
  }, [open, currentUserId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !startingId) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, startingId, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      String(m.display_name || 'KSL Friend')
        .toLowerCase()
        .includes(q)
    );
  }, [members, search]);

  if (!open) return null;

  async function handleStartChat(friendId) {
    if (!supabase || startingId) return;
    setStartingId(friendId);
    setError(null);
    try {
      const { data: convId, error: rpcErr } = await supabase.rpc(
        'get_or_create_direct',
        { p_other_user: friendId }
      );
      if (rpcErr || !convId) {
        setError(
          formatChatError(rpcErr, 'Could not open a 1:1 chat with this friend.')
        );
        return;
      }
      onConversationReady(convId);
    } catch (err) {
      setError(
        formatChatError(err, 'Could not open a 1:1 chat with this friend.')
      );
    } finally {
      setStartingId(null);
    }
  }

  return (
    <SheetModal
      open={open}
      titleId="new-chat-title"
      title="Start a 1:1 chat"
      subtitle="Private between you and that KSL friend"
      onClose={onClose}
      closeLabel="Close new chat dialog"
      closeDisabled={Boolean(startingId)}
      maxWidthClass="sm:max-w-md"
    >
      <div className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 text-sm text-[var(--ksl-danger-text)]"
          >
            <p className="font-semibold break-words">{error.message}</p>
            {error.code ? (
              <p className="text-[11px] opacity-80">Code: {error.code}</p>
            ) : null}
          </div>
        ) : null}

        <div className="relative">
          <Search
            className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search KSL friends"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search KSL friends..."
            className={`${CONTROL_INPUT_CLASSES} pl-10`}
          />
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-3 text-sm text-[var(--ksl-text-secondary)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
            <span>Loading friends...</span>
          </div>
        ) : members.length === 0 ? (
          <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] p-6 text-center text-sm text-[var(--ksl-text-secondary)]">
            No other active KSL members yet.
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] p-6 text-center text-sm text-[var(--ksl-text-secondary)]">
            No friends matched &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((friend) => {
              const name = friend.display_name?.trim() || 'KSL Friend';
              const busy = startingId === friend.id;
              return (
                <button
                  key={friend.id}
                  type="button"
                  disabled={Boolean(startingId)}
                  onClick={() => handleStartChat(friend.id)}
                  className="w-full min-h-[56px] px-3.5 py-2 rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] hover:bg-[var(--ksl-accent-soft)]/50 hover:border-[var(--ksl-accent)] disabled:opacity-60 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={friend.avatar_url} name={name} sizeClass="w-10 h-10 text-sm" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[var(--ksl-text-primary)] truncate">{name}</p>
                      <p className="text-[11px] text-[var(--ksl-text-muted)]">
                        {formatRoleLabel(friend.role)}
                      </p>
                    </div>
                  </div>

                  {busy ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="text-xs font-bold text-[var(--ksl-accent-text)] shrink-0">
                      Message
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </SheetModal>
  );
}

export default function ChatConversationList({
  conversations,
  loading,
  error,
  activeConversationId,
  currentUserId,
  nicknames = {},
  onSelectConversation,
  onRetry,
}) {
  const [newChatOpen, setNewChatOpen] = useState(false);

  // Dynamic sorting: conversations automatically sort by time of latest message sent
  const sortedConversations = useMemo(() => {
    return [...conversations].sort((a, b) => {
      const timeA = a.last_message_at
        ? new Date(a.last_message_at).getTime()
        : new Date(a.created_at || 0).getTime();
      const timeB = b.last_message_at
        ? new Date(b.last_message_at).getTime()
        : new Date(b.created_at || 0).getTime();
      return timeB - timeA;
    });
  }, [conversations]);

  return (
    <div className="flex flex-col h-full min-w-0 bg-[var(--ksl-surface)] rounded-2xl border border-[var(--ksl-border)] shadow-ksl-sm overflow-hidden">
      <div className="shrink-0 px-4 py-3.5 border-b border-[var(--ksl-border)] bg-[var(--ksl-surface)] flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-[var(--ksl-text-primary)] truncate">
            Chats
          </h1>
          <p className="text-xs text-[var(--ksl-text-muted)] truncate">
            Group &amp; private 1:1 messages
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewChatOpen(true)}
          className={getButtonClasses({ variant: 'primary', size: 'sm', className: 'shrink-0' })}
        >
          <MessageSquarePlus className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>New chat</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {loading && conversations.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-3 text-sm text-[var(--ksl-text-secondary)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
            <span>Loading chats...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 space-y-3 text-sm text-[var(--ksl-danger-text)]"
          >
            <p className="font-semibold break-words">{error.message}</p>
            {error.code ? (
              <p className="text-[11px] opacity-80">Code: {error.code}</p>
            ) : null}
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className={getButtonClasses({ variant: 'danger', size: 'sm' })}
              >
                Try again
              </button>
            ) : null}
          </div>
        ) : sortedConversations.length === 0 ? (
          <EmptyState
            illustration="chat"
            title="No chats yet"
            description='Tap "New chat" to start a private 1:1 conversation.'
          />
        ) : (
          sortedConversations.map((conv) => {
            const isGroup = conv.type === 'group';
            const isCircleGroup = isGroup && Boolean(conv.circle_id);
            const isActive = conv.id === activeConversationId;
            const groupAvatar = conv.avatar_url || conv.group_avatar_url || null;

            const nameInfo = !isGroup && conv.other_user_id
              ? resolveDisplayName(conv.other_user_id, conv.other_display_name, nicknames)
              : null;
            const title = isGroup
              ? conv.name || 'KSL Kutumba Samithi'
              : nameInfo?.displayName || conv.other_display_name || 'KSL Friend';
            const unread = Math.max(0, Number(conv.unread_count || 0));

            let previewText = 'No messages yet — say Namaskara!';
            if (conv.last_message_id) {
              if (conv.last_message_deleted) {
                previewText = 'Message deleted';
              } else if (isGroup) {
                const who =
                  conv.last_message_sender_id === currentUserId
                    ? 'You'
                    : (nicknames[conv.last_message_sender_id] || conv.last_message_sender_name || 'Friend').split(' ')[0];
                previewText = `${who}: ${conv.last_message_preview || 'Message'}`;
              } else {
                const prefix =
                  conv.last_message_sender_id === currentUserId ? 'You: ' : '';
                previewText = `${prefix}${conv.last_message_preview || 'Message'}`;
              }
            }

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv.id)}
                className={`w-full min-h-[68px] p-3 rounded-2xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)]'
                    : 'bg-transparent border-transparent hover:bg-[var(--ksl-surface-muted)] hover:border-[var(--ksl-border)]'
                }`}
              >
                {isGroup ? (
                  groupAvatar ? (
                    <img
                      src={groupAvatar}
                      alt={title}
                      className="w-11 h-11 rounded-full object-cover shrink-0 shadow-ksl-sm border border-[var(--ksl-border)]"
                    />
                  ) : (
                    <div
                      className={`w-11 h-11 rounded-full text-[var(--ksl-on-media)] flex items-center justify-center shrink-0 shadow-ksl-sm ${
                        isCircleGroup ? 'bg-[var(--ksl-accent)]' : 'bg-[var(--ksl-accent)]'
                      }`}
                    >
                      <Users className="w-5 h-5" aria-hidden="true" />
                    </div>
                  )
                ) : (
                  <Avatar
                    src={conv.other_avatar_url}
                    name={title}
                    sizeClass="w-11 h-11 text-sm"
                  />
                )}

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="font-semibold text-sm text-[var(--ksl-text-primary)] truncate">
                        {title}
                      </p>
                      {isGroup ? (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            isCircleGroup
                              ? 'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]'
                              : 'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]'
                          }`}
                        >
                          {isCircleGroup ? 'Circle' : 'Everyone'}
                        </span>
                      ) : null}
                    </div>
                    {conv.last_message_at ? (
                      <span
                        className={`text-[11px] shrink-0 ksl-num ${
                          unread > 0
                            ? 'font-semibold text-[var(--ksl-accent-text)]'
                            : 'text-[var(--ksl-text-muted)]'
                        }`}
                      >
                        {formatChatListTime(conv.last_message_at)}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <p
                      className={`text-xs truncate ${
                        conv.last_message_deleted
                          ? 'italic text-[var(--ksl-text-muted)]'
                          : unread > 0
                            ? 'font-semibold text-[var(--ksl-text-primary)]'
                            : 'text-[var(--ksl-text-secondary)]'
                      }`}
                    >
                      {previewText}
                    </p>

                    {unread > 0 ? (
                      <span
                        aria-label={`${unread} unread messages`}
                        className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-[11px] font-semibold inline-flex items-center justify-center shrink-0 ksl-num"
                      >
                        {unread > 99 ? '99+' : unread}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      <NewDirectChatModal
        open={newChatOpen}
        currentUserId={currentUserId}
        onClose={() => setNewChatOpen(false)}
        onConversationReady={(convId) => {
          setNewChatOpen(false);
          onSelectConversation(convId);
        }}
      />
    </div>
  );
}

