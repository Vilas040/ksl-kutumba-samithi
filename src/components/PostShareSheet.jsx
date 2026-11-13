import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ExternalLink,
  Link2,
  Loader2,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useScrollLock } from '../hooks/useScrollLock';
import Avatar from './Avatar';
import { formatPostError } from '../lib/postHelpers';

export default function PostShareSheet({
  open,
  onClose,
  post,
  thumbnailUrl,
  onToast,
}) {
  const { user, profile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState([]);
  const [members, setMembers] = useState([]);
  const [loadError, setLoadError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTargets, setSelectedTargets] = useState(new Map()); // key -> { id, type, name }
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  const [viewportBottomOffset, setViewportBottomOffset] = useState(0);

  // Keyboard offset tracking via visualViewport
  useEffect(() => {
    if (!open) return undefined;

    const handleViewportChange = () => {
      if (!window.visualViewport) return;
      const vv = window.visualViewport;
      const offset = window.innerHeight - (vv.height + vv.offsetTop);
      setViewportBottomOffset(Math.max(0, Math.round(offset)));
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
      handleViewportChange();
    }

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
    };
  }, [open]);

  useScrollLock(open);

  // Listen for Escape key
  useEffect(() => {
    if (!open) return undefined;

    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Load available group chats and active members
  const loadTargets = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setLoading(true);
    setLoadError(null);

    try {
      const [convsRes, membersRes] = await Promise.allSettled([
        supabase.rpc('get_my_conversations'),
        supabase.rpc('get_members_directory'),
      ]);

      if (convsRes.status === 'fulfilled' && Array.isArray(convsRes.value.data)) {
        const groupList = convsRes.value.data
          .filter((c) => c.type === 'group')
          .map((c) => ({
            id: c.id,
            type: 'group',
            name: c.name || 'Group Chat',
            circleId: c.circle_id,
          }));
        setGroups(groupList);
      }

      if (membersRes.status === 'fulfilled' && Array.isArray(membersRes.value.data)) {
        const memberList = membersRes.value.data
          .filter((m) => m.id !== user.id && !m.is_blocked)
          .map((m) => ({
            id: m.id,
            type: 'member',
            name: m.display_name?.trim() || 'KSL Member',
            avatarUrl: m.avatar_url,
          }));
        setMembers(memberList);
      }
    } catch (err) {
      setLoadError(formatPostError(err, 'Could not load your chats or members.'));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (open) {
      loadTargets();
      setSelectedTargets(new Map());
      setNote('');
      setSearchQuery('');
      setSendError('');
    }
  }, [open, loadTargets]);

  // Filtering by search query
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return groups;
    const q = searchQuery.toLowerCase();
    return groups.filter((g) => g.name.toLowerCase().includes(q));
  }, [groups, searchQuery]);

  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) return members;
    const q = searchQuery.toLowerCase();
    return members.filter((m) => m.name.toLowerCase().includes(q));
  }, [members, searchQuery]);

  // Toggle selection
  const handleToggleTarget = (target) => {
    const key = `${target.type}:${target.id}`;
    setSelectedTargets((prev) => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        if (next.size >= 10) {
          setSendError('You can select at most 10 chats at a time.');
          return prev;
        }
        setSendError('');
        next.set(key, target);
      }
      return next;
    });
  };

  // "Others" handler (outsiders public link)
  const handleShareOthers = async () => {
    if (!post?.id) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareUrl = `${origin}/p/${post.id}`;
    const myFirstName =
      (profile?.display_name || user?.email || 'A friend').trim().split(' ')[0] || 'A friend';
    const shareText = `${myFirstName} shared a photo from KSL Kutumba Samithi. Log in as a visitor to see it.`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'KSL Kutumba Samithi',
          text: shareText,
          url: shareUrl,
        });
        onToast?.('Shared');
        onClose();
        return;
      } catch (err) {
        if (err.name === 'AbortError') return; // User dismissed share sheet
        // Fallback to clipboard below
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast?.('Link copied');
      onClose();
    } catch {
      onToast?.('Could not copy link');
    }
  };

  // Submit send
  const handleSend = async () => {
    if (selectedTargets.size === 0 || sending || !post?.id) return;
    setSending(true);
    setSendError('');

    const targetList = Array.from(selectedTargets.values()).map((t) => ({
      id: t.id,
      type: t.type,
    }));

    try {
      const { data, error: rpcErr } = await supabase.rpc('share_post_to_chats', {
        p_post_id: post.id,
        p_targets: targetList,
        p_note: note.trim() || null,
      });

      if (rpcErr) {
        setSendError(formatPostError(rpcErr, 'Could not share this post right now.').message);
        return;
      }

      const results = Array.isArray(data) ? data : [];
      const failures = results.filter((r) => !r.success);
      const successes = results.filter((r) => r.success);

      if (failures.length === 0) {
        // All succeeded
        onToast?.(`Shared with ${successes.length}`);
        onClose();
      } else {
        // Some failed - uncheck succeeded ones, keep failed ones open
        const failedIds = new Set(failures.map((f) => f.target_id));
        setSelectedTargets((prev) => {
          const next = new Map();
          for (const [key, target] of prev.entries()) {
            if (failedIds.has(target.id)) {
              next.set(key, target);
            }
          }
          return next;
        });

        const failedNames = failures
          .map((f) => {
            const match = targetList.find((t) => t.id === f.target_id);
            const found =
              groups.find((g) => g.id === f.target_id) ||
              members.find((m) => m.id === f.target_id);
            return found?.name || 'A chat';
          })
          .join(', ');

        setSendError(`Failed to share with: ${failedNames}. Please try again.`);
      }
    } catch (err) {
      setSendError(formatPostError(err, 'Failed to share post.').message);
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  const selectedCount = selectedTargets.size;
  const primaryImg = post?.images?.[0] || {};
  const imgWidth = post?.image_width || primaryImg.width;
  const imgHeight = post?.image_height || primaryImg.height;
  const thumbRatio = imgWidth && imgHeight ? `${imgWidth} / ${imgHeight}` : '1 / 1';

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share post"
      className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/60 backdrop-blur-xs transition-opacity duration-200 touch-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div
        style={{
          maxHeight: '85dvh',
          paddingBottom: `${viewportBottomOffset}px`,
        }}
        className="w-full max-w-lg mx-auto bg-[var(--surface)] border-t border-[var(--border)] rounded-t-[28px] shadow-2xl flex flex-col overflow-hidden transition-all duration-150 touch-auto"
      >
        {/* Drag handle & Header */}
        <div className="pt-2.5 pb-2 px-4 flex flex-col items-center border-b border-[var(--border)] shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--muted)]/40 mb-2" aria-hidden="true" />
          <div className="w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {thumbnailUrl ? (
                <div
                  style={{ aspectRatio: thumbRatio }}
                  className="w-9 h-9 max-h-9 rounded-lg overflow-hidden bg-[var(--surface-2)] shrink-0 border border-[var(--border)] flex items-center justify-center"
                >
                  <img
                    src={thumbnailUrl}
                    alt="Post thumbnail"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : null}
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-[var(--text)] truncate">
                  Share post
                </h3>
                <p className="text-[11px] text-[var(--muted)] truncate">
                  By {post?.author_name || 'KSL Friend'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close share sheet"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Search input field (16px to prevent iOS Safari auto-zoom) */}
        <div className="p-3 border-b border-[var(--border)] shrink-0">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[var(--muted)] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats and members..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] transition-colors"
            />
          </div>
        </div>

        {/* Scrollable list of Groups & Members */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-5 min-h-[180px]">
          {loadError ? (
            <div className="p-4 rounded-xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/20 text-[var(--accent-red)] text-xs text-center">
              {loadError.message}
            </div>
          ) : loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-[var(--muted)] gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--primary)]" aria-hidden="true" />
              <p className="text-xs">Loading chats...</p>
            </div>
          ) : (
            <>
              {/* Groups Section */}
              {filteredGroups.length > 0 ? (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-[var(--muted)] uppercase tracking-wider px-2">
                    Groups
                  </h4>
                  <div className="space-y-1">
                    {filteredGroups.map((group) => {
                      const key = `group:${group.id}`;
                      const isSelected = selectedTargets.has(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleToggleTarget(group)}
                          className="w-full min-h-[48px] px-3 py-2 rounded-2xl hover:bg-[var(--surface-2)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                              <Users className="w-5 h-5" />
                            </div>
                            <span className="font-semibold text-sm text-[var(--text)] truncate">
                              {group.name}
                            </span>
                          </div>

                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                              isSelected
                                ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                                : 'border-2 border-[var(--border)]'
                            }`}
                          >
                            {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Members Section */}
              {filteredMembers.length > 0 ? (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-[var(--muted)] uppercase tracking-wider px-2">
                    Members
                  </h4>
                  <div className="space-y-1">
                    {filteredMembers.map((member) => {
                      const key = `member:${member.id}`;
                      const isSelected = selectedTargets.has(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleToggleTarget(member)}
                          className="w-full min-h-[48px] px-3 py-2 rounded-2xl hover:bg-[var(--surface-2)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              src={member.avatarUrl}
                              name={member.name}
                              sizeClass="w-10 h-10 text-sm"
                              roundedClass="rounded-full"
                            />
                            <span className="font-semibold text-sm text-[var(--text)] truncate">
                              {member.name}
                            </span>
                          </div>

                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                              isSelected
                                ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                                : 'border-2 border-[var(--border)]'
                            }`}
                          >
                            {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Action row at very END of list: Others (Outsiders) */}
              <div className="pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={handleShareOthers}
                  className="w-full min-h-[52px] px-3 py-2.5 rounded-2xl bg-[var(--surface-2)] hover:bg-[var(--surface-2)]/80 border border-[var(--border)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[var(--surface)] text-[var(--primary)] border border-[var(--border)] flex items-center justify-center shrink-0">
                      <Link2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[var(--text)] truncate">
                        Share with someone outside the circle
                      </p>
                      <p className="text-xs text-[var(--muted)] truncate">
                        Sends a link with visitor login
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-[var(--muted)] shrink-0 mr-1" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Sticky bottom bar: Note input (max 140, 16px) & "Send to N" button */}
        <div className="p-3 border-t border-[var(--border)] bg-[var(--surface)] shrink-0 space-y-2.5 pb-[max(1.25rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))]">
          {sendError ? (
            <p className="text-xs font-semibold text-[var(--accent-red)] px-1">{sendError}</p>
          ) : null}

          <div className="relative">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 140))}
              placeholder="Send a message..."
              maxLength={140}
              className="w-full min-h-[44px] px-3.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] transition-colors pr-14"
            />
            {note.length > 0 ? (
              <span className="tabular-nums absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] text-[var(--muted)] font-mono">
                {note.length}/140
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={selectedCount === 0 || sending}
            onClick={handleSend}
            className="w-full min-h-[48px] px-4 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity cursor-pointer shadow-ksl-sm"
          >
            {sending ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Send to {selectedCount}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

