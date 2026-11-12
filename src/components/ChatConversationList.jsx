import { useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  MessageSquarePlus,
  Search,
  Users,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import {
  formatChatError,
  formatChatListTime,
} from '../lib/chatHelpers';
import { formatRoleLabel } from '../lib/authHelpers';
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
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-title"
    >
      <div className="w-full sm:max-w-md min-h-dvh max-h-dvh sm:min-h-0 sm:max-h-[85dvh] bg-[#FFFBF5] sm:bg-white sm:rounded-3xl border-0 sm:border border-[#EADFD2] shadow-xl flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-[#EADFD2] bg-[#FFF7EC] sm:bg-white flex items-center justify-between gap-3 safe-top safe-x">
          <div className="min-w-0">
            <h2
              id="new-chat-title"
              className="text-lg font-extrabold text-[#231B15] truncate"
            >
              Start a 1:1 chat
            </h2>
            <p className="text-xs text-[#7A5438] truncate">
              Private between you and that KSL friend
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(startingId)}
            aria-label="Close new chat dialog"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5C4B3E] hover:bg-[#F7EFE4] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 safe-x safe-bottom">
          {error ? (
            <div
              role="alert"
              className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm text-[#DC2626]"
            >
              <p className="font-semibold break-words">{error.message}</p>
              {error.code ? (
                <p className="text-[11px] opacity-80">Code: {error.code}</p>
              ) : null}
            </div>
          ) : null}

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#7A5438] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search KSL friends"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search KSL friends..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base text-[#231B15]"
            />
          </div>

          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2.5 text-sm text-[#5C4B3E]">
              <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
              <span>Loading friends...</span>
            </div>
          ) : members.length === 0 ? (
            <div className="rounded-2xl border border-[#EADFD2] bg-white p-6 text-center text-sm text-[#5C4B3E]">
              No other active KSL members yet.
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#EADFD2] bg-white p-6 text-center text-sm text-[#5C4B3E]">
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
                    className="w-full min-h-[56px] px-3.5 py-2 rounded-2xl border border-[#EADFD2] bg-white hover:bg-[#FFF7EC] hover:border-[#E86A33]/60 disabled:opacity-60 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={friend.avatar_url} name={name} sizeClass="w-10 h-10 text-sm" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#231B15] truncate">{name}</p>
                        <p className="text-[11px] text-[#7A5438]">
                          {formatRoleLabel(friend.role)}
                        </p>
                      </div>
                    </div>

                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#E86A33] shrink-0" aria-hidden="true" />
                    ) : (
                      <span className="text-xs font-bold text-[#C94F1D] shrink-0">
                        Message
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ChatConversationList({
  conversations,
  loading,
  error,
  activeConversationId,
  currentUserId,
  onSelectConversation,
  onRetry,
}) {
  const [newChatOpen, setNewChatOpen] = useState(false);

  return (
    <div className="flex flex-col h-full min-w-0 bg-white lg:rounded-3xl border border-[#EADFD2] shadow-xs overflow-hidden rounded-3xl">
      <div className="shrink-0 px-4 py-3.5 border-b border-[#EADFD2] bg-[#FFF7EC] flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold text-[#231B15] truncate">
            Chats
          </h1>
          <p className="text-xs text-[#7A5438] truncate">
            Group &amp; private 1:1 messages
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewChatOpen(true)}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs transition-colors cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>New chat</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {loading && conversations.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2.5 text-sm text-[#5C4B3E]">
            <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
            <span>Loading chats...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-2.5 text-sm text-[#DC2626]"
          >
            <p className="font-semibold break-words">{error.message}</p>
            {error.code ? (
              <p className="text-[11px] opacity-80">Code: {error.code}</p>
            ) : null}
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#231B15] text-white text-xs font-bold cursor-pointer"
              >
                Try again
              </button>
            ) : null}
          </div>
        ) : conversations.length === 0 ? (
          <div className="rounded-2xl border border-[#EADFD2] bg-[#FFFBF5] p-6 text-center space-y-2">
            <p className="text-sm font-bold text-[#231B15]">No chats yet</p>
            <p className="text-xs text-[#6A5749]">
              Tap &ldquo;New chat&rdquo; to start a private 1:1 conversation.
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isGroup = conv.type === 'group';
            const isActive = conv.id === activeConversationId;
            const title = isGroup
              ? conv.name || 'KSL Kutumba Samithi'
              : conv.other_display_name || 'KSL Friend';
            const unread = Math.max(0, Number(conv.unread_count || 0));

            let previewText = 'No messages yet — say Namaskara!';
            if (conv.last_message_id) {
              if (conv.last_message_deleted) {
                previewText = 'Message deleted';
              } else if (isGroup) {
                const who =
                  conv.last_message_sender_id === currentUserId
                    ? 'You'
                    : (conv.last_message_sender_name || 'Friend').split(' ')[0];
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
                    ? 'bg-[#FFF2DF] border-[#E86A33]'
                    : 'bg-white border-transparent hover:bg-[#FFFBF5] hover:border-[#EADFD2]'
                }`}
              >
                {isGroup ? (
                  <div className="w-11 h-11 rounded-full bg-[#E86A33] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Users className="w-5 h-5" aria-hidden="true" />
                  </div>
                ) : (
                  <Avatar
                    src={conv.other_avatar_url}
                    name={title}
                    sizeClass="w-11 h-11 text-sm"
                  />
                )}

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <p className="font-extrabold text-sm text-[#231B15] truncate">
                      {title}
                    </p>
                    {conv.last_message_at ? (
                      <span
                        className={`text-[11px] shrink-0 ${
                          unread > 0
                            ? 'font-extrabold text-[#C94F1D]'
                            : 'text-[#8C7461]'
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
                          ? 'italic text-[#8C7461]'
                          : unread > 0
                            ? 'font-semibold text-[#231B15]'
                            : 'text-[#6A5749]'
                      }`}
                    >
                      {previewText}
                    </p>

                    {unread > 0 ? (
                      <span
                        aria-label={`${unread} unread messages`}
                        className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#E86A33] text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0"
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

