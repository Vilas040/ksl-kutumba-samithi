import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ChevronUp,
  Info,
  Loader2,
  Paperclip,
  Phone,
  Send,
  Smile,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import ChatConversationList from '../components/ChatConversationList';
import ChatMessageBubble from '../components/ChatMessageBubble';
import SwipeToReplyRow from '../components/SwipeToReplyRow';
import ReplyBar from '../components/ReplyBar';
import ConfirmDialog from '../components/ConfirmDialog';
import ContactInfoSheet from '../components/ContactInfoSheet';
import ErrorBoundary from '../components/ErrorBoundary';
import GroupInfoSheet from '../components/GroupInfoSheet';
import SaalaLendModal from '../components/SaalaLendModal';
import SettleUpSheet from '../components/SettleUpSheet';
import StickerPickerPanel from '../components/StickerPickerPanel';
import ThemeToggleButton from '../components/ThemeToggleButton';
import FloatingReactionBar from '../components/FloatingReactionBar';
import ReactionDetailsSheet from '../components/ReactionDetailsSheet';
import { Badge, EmptyState, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useScrollLock } from '../hooks/useScrollLock';
import { emitChatUpdated } from '../hooks/useChatUnread';
import { useMemberNicknames, resolveDisplayName } from '../lib/nicknameHelpers';
import { DEFAULT_QUICK_REACTIONS, aggregateReactions } from '../lib/reactionHelpers';

const EmojiPickerSheet = lazy(() => import('../components/EmojiPickerSheet'));
import {
  CHAT_BODY_MAX_LENGTH,
  CHAT_PAGE_SIZE,
  formatChatDateDivider,
  formatChatError,
  getISTDateKey,
  isNearBottom,
  readVideoDurationSeconds,
  validateChatMediaFile,
  validateChatMessagePayload,
  validateVideoDuration,
  sortConversationsByRecent,
} from '../lib/chatHelpers';
import { buildWhatsAppUrl } from '../lib/contactHelpers';
import { compressChatImage } from '../lib/imageCompression';
import { supabase } from '../lib/supabase';

const MEDIA_NOTICE_KEY = 'ksl_chat_media_30d_notice_seen';

export default function ChatPage() {
  const { id: activeConversationId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Conversations & sender profiles cache
  const [conversations, setConversations] = useState([]);
  const [convsLoading, setConvsLoading] = useState(true);
  const [convsError, setConvsError] = useState(null);
  const [profileMap, setProfileMap] = useState({});

  // Stickers catalog cache
  const [stickerPacks, setStickerPacks] = useState([]);
  const [stickers, setStickers] = useState([]);
  const [stickerUrls, setStickerUrls] = useState({});
  const [stickersLoading, setStickersLoading] = useState(true);

  // Active thread messages + optimistic failed/pending messages
  const [messages, setMessages] = useState([]);
  const [pendingMessages, setPendingMessages] = useState([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [hasNewUnreadBelow, setHasNewUnreadBelow] = useState(false);

  // Batch-signed chat media URLs: { [media_path]: url }
  const [mediaUrls, setMediaUrls] = useState({});
  const signedPathsRef = useRef(new Set());

  // Live Saala cards shown inside chat threads: { [saala_request_id]: cardRow }
  const [saalaCardsById, setSaalaCardsById] = useState({});
  // Shared posts shown inside chat threads: { [post_id]: postCardRow }
  const [sharedPostsById, setSharedPostsById] = useState({});
  const [lendModalReq, setLendModalReq] = useState(null);
  const [saalaPayState, setSaalaPayState] = useState({
    open: false,
    request: null,
    amountPaise: null,
  });

  // 1:1 WhatsApp contact
  const [directWhatsappUrl, setDirectWhatsappUrl] = useState('');

  // Swipe-to-reply drafts per conversation: { [convId]: replyTargetObject }
  const [replyDrafts, setReplyDrafts] = useState({});
  const [jumpToast, setJumpToast] = useState('');
  const jumpToastTimerRef = useRef(null);
  const prevReplyTargetRef = useRef(null);

  // Message Reactions & Quick Reactions state
  const [quickReactions, setQuickReactions] = useState(DEFAULT_QUICK_REACTIONS);
  const [savingQuickReactions, setSavingQuickReactions] = useState(false);
  const [floatingBarState, setFloatingBarState] = useState({
    open: false,
    message: null,
    targetRect: null,
  });
  const [emojiPickerState, setEmojiPickerState] = useState({
    open: false,
    message: null,
  });
  const [detailsSheetState, setDetailsSheetState] = useState({
    open: false,
    message: null,
    reactionsDetail: [],
    loading: false,
  });

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [composerError, setComposerError] = useState(null);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [show30DayModal, setShow30DayModal] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Delete & lightbox state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState('');

  // WhatsApp-style Group & Contact Info sheets + custom nicknames
  const { nicknames, getDisplayName } = useMemberNicknames(supabase);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [contactInfoUser, setContactInfoUser] = useState(null);

  // Overlays state
  const isOverlayOpen = Boolean(
    show30DayModal ||
    lightboxUrl ||
    groupInfoOpen ||
    contactInfoUser ||
    deleteTarget ||
    floatingBarState.open ||
    emojiPickerState.open ||
    detailsSheetState.open
  );
  useScrollLock(isOverlayOpen);

  // Realtime connection status
  const [realtimeState, setRealtimeState] = useState('CONNECTING'); // CONNECTING | SUBSCRIBED | RECONNECTING

  // Mobile virtual keyboard viewport tracking
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' && window.visualViewport
      ? window.visualViewport.height
      : null
  );

  const threadContainerRef = useRef(null);
  const bottomAnchorRef = useRef(null);
  const messagesWrapperRef = useRef(null);
  const isPinnedToBottomRef = useRef(true);
  const sectionRef = useRef(null);
  const mediaInputRef = useRef(null);
  const composerRef = useRef(null);
  const shouldScrollBottomOnNextRenderRef = useRef(false);
  const lastMarkedConvRef = useRef(null);

  // Lock outer body scrolling on mobile so swiping chat never moves outer page/headers
  const isMobileClient = typeof window !== 'undefined' && window.innerWidth < 1024;
  useScrollLock(Boolean(activeConversationId && isMobileClient));

  useEffect(() => {
    if (typeof window === 'undefined' || !activeConversationId) return undefined;
    const isMobile = window.innerWidth < 1024;
    if (!isMobile) return undefined;

    const vv = window.visualViewport;
    const updateViewport = () => {
      // Keep outer page window scroll pinned at 0 so keyboard never shifts page
      if (window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
      if (vv) {
        setViewportHeight(Math.round(vv.height));
      } else {
        setViewportHeight(window.innerHeight);
      }
    };

    updateViewport();
    if (vv) {
      vv.addEventListener('resize', updateViewport);
      vv.addEventListener('scroll', updateViewport);
    }
    window.addEventListener('resize', updateViewport);
    window.addEventListener('scroll', updateViewport);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', updateViewport);
        vv.removeEventListener('scroll', updateViewport);
      }
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('scroll', updateViewport);
    };
  }, [activeConversationId]);

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!supabase || !user?.id) return;
    if (!silent) {
      setConvsLoading(true);
      setConvsError(null);
    }
    try {
      const { data, error } = await supabase.rpc('get_my_conversations');
      if (error) {
        if (!silent) {
          setConvsError(formatChatError(error, 'Could not load your chats.'));
        }
        return;
      }
      const list = Array.isArray(data) ? [...data] : [];
      list.sort((a, b) => {
        const timeA = a.last_message_at
          ? new Date(a.last_message_at).getTime()
          : new Date(a.created_at || 0).getTime();
        const timeB = b.last_message_at
          ? new Date(b.last_message_at).getTime()
          : new Date(b.created_at || 0).getTime();
        return timeB - timeA;
      });
      setConversations(list);
    } catch (err) {
      if (!silent) {
        setConvsError(formatChatError(err, 'Could not load your chats.'));
      }
    } finally {
      if (!silent) setConvsLoading(false);
    }
  }, [user?.id]);

  const loadStickers = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setStickersLoading(true);
    try {
      const [packsRes, stickersRes] = await Promise.all([
        supabase
          .from('sticker_packs')
          .select('id, name, owner_id, is_builtin, created_at')
          .order('is_builtin', { ascending: false })
          .order('created_at', { ascending: true }),
        supabase
          .from('stickers')
          .select('id, pack_id, label, storage_path, uploaded_by, created_at')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true }),
      ]);

      if (!packsRes.error && Array.isArray(packsRes.data)) {
        setStickerPacks(packsRes.data);
      }

      if (!stickersRes.error && Array.isArray(stickersRes.data)) {
        const list = stickersRes.data;
        setStickers(list);

        const nextUrls = {};
        const customPaths = [];
        for (const s of list) {
          if (s.storage_path?.startsWith('/')) {
            nextUrls[s.id] = s.storage_path;
          } else if (s.storage_path) {
            customPaths.push(s.storage_path);
          }
        }

        if (customPaths.length > 0) {
          const { data: signed } = await supabase.storage
            .from('stickers')
            .createSignedUrls(customPaths, 3600);
          if (Array.isArray(signed)) {
            const pathToUrl = new Map();
            for (const entry of signed) {
              if (entry?.path && entry?.signedUrl) {
                pathToUrl.set(entry.path, entry.signedUrl);
              }
            }
            for (const s of list) {
              if (!s.storage_path?.startsWith('/') && pathToUrl.has(s.storage_path)) {
                nextUrls[s.id] = pathToUrl.get(s.storage_path);
              }
            }
          }
        }

        setStickerUrls(nextUrls);
      }
    } catch {
      // Non-fatal
    } finally {
      setStickersLoading(false);
    }
  }, [user?.id]);

  const loadProfiles = useCallback(async () => {
    if (!supabase || !user?.id) return;
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url, role, is_blocked');
      if (Array.isArray(data)) {
        const map = {};
        for (const p of data) {
          map[p.id] = p;
        }
        setProfileMap(map);
      }
    } catch {
      // Non-fatal
    }
  }, [user?.id]);

  useEffect(() => {
    loadConversations();
    loadStickers();
    loadProfiles();
  }, [loadConversations, loadStickers, loadProfiles]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const loadSaalaCards = useCallback(async (requestIds) => {
    if (!supabase || !user?.id || !Array.isArray(requestIds) || requestIds.length === 0) {
      return;
    }
    const uniqueIds = Array.from(new Set(requestIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;

    try {
      const { data, error } = await supabase.rpc('get_saala_cards', {
        p_request_ids: uniqueIds,
      });
      if (error || !Array.isArray(data)) return;
      setSaalaCardsById((prev) => {
        const next = { ...prev };
        for (const row of data) {
          if (row?.id) next[row.id] = row;
        }
        return next;
      });
    } catch {
      // Non-fatal if migration hasn't been run yet
    }
  }, [user?.id]);

  // Hydrate Saala cards whenever thread messages change
  useEffect(() => {
    const ids = messages
      .filter((m) => m.kind === 'saala_card' && m.saala_request_id)
      .map((m) => m.saala_request_id);
    if (ids.length > 0) {
      loadSaalaCards(ids);
    }
  }, [messages, loadSaalaCards]);

  // Hydrate shared posts whenever thread messages change
  const loadSharedPosts = useCallback(async (postIds) => {
    if (!supabase || !Array.isArray(postIds) || postIds.length === 0) return;
    const uniqueIds = Array.from(new Set(postIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;

    try {
      const { data, error } = await supabase.rpc('get_shared_posts_cards', {
        p_post_ids: uniqueIds,
      });
      if (error || !Array.isArray(data)) return;

      const paths = data.map((d) => d.storage_path).filter(Boolean);
      let signedMap = {};
      if (paths.length > 0) {
        const { data: signedData } = await supabase.storage
          .from('post-images')
          .createSignedUrls(paths, 3600);
        if (Array.isArray(signedData)) {
          for (const item of signedData) {
            if (item?.path && item?.signedUrl) {
              signedMap[item.path] = item.signedUrl;
            }
          }
        }
      }

      setSharedPostsById((prev) => {
        const next = { ...prev };
        for (const row of data) {
          if (row?.id) {
            next[row.id] = {
              ...row,
              signedUrl: signedMap[row.storage_path] || null,
            };
          }
        }
        return next;
      });
    } catch {
      // Non-fatal if migration hasn't been run yet
    }
  }, []);

  useEffect(() => {
    const ids = messages
      .filter((m) => m.kind === 'post_share' && m.post_id)
      .map((m) => m.post_id);
    if (ids.length > 0) {
      loadSharedPosts(ids);
    }
  }, [messages, loadSharedPosts]);

  // Touch a conversation to immediately bump it to index 0 with latest preview & timestamp
  const touchConversationMessage = useCallback(
    (convId, previewText, messageKind = 'text') => {
      if (!convId) return;
      setConversations((prev) => {
        const now = new Date().toISOString();
        const exists = prev.some((c) => c.id === convId);
        if (!exists) return prev;
        const updated = prev.map((c) => {
          if (c.id !== convId) return c;
          return {
            ...c,
            last_message_at: now,
            last_message_preview: previewText || c.last_message_preview,
            last_message_kind: messageKind || c.last_message_kind,
          };
        });
        return sortConversationsByRecent(updated);
      });
    },
    []
  );

  // Navigate to or create a direct chat from the profile sheet
  const handleOpenDirectChatWithUser = useCallback(
    async (targetUserId) => {
      if (!supabase || !targetUserId) return;
      try {
        const { data: convId, error } = await supabase.rpc('get_or_create_direct', {
          p_other_user: targetUserId,
        });
        if (!error && convId) {
          setContactInfoUser(null);
          setGroupInfoOpen(false);
          navigate(`/chat/${convId}`);
          loadConversations({ silent: true });
        }
      } catch {
        // Non-fatal
      }
    },
    [navigate, loadConversations]
  );

  // Batch sign chat-media URLs cleanly for un-expired, non-deleted media
  const ensureMediaSigned = useCallback(async (msgList) => {
    if (!supabase || !Array.isArray(msgList) || msgList.length === 0) return;
    const needed = [];
    for (const m of msgList) {
      if (
        !m.deleted_at &&
        !m.media_expired &&
        (m.kind === 'image' || m.kind === 'video') &&
        m.media_path &&
        !signedPathsRef.current.has(m.media_path)
      ) {
        needed.push(m.media_path);
        signedPathsRef.current.add(m.media_path);
      }
      const replyMedia = m.reply_media_path || m.reply?.media_path;
      if (
        replyMedia &&
        !signedPathsRef.current.has(replyMedia)
      ) {
        needed.push(replyMedia);
        signedPathsRef.current.add(replyMedia);
      }
    }

    if (needed.length === 0) return;

    try {
      const { data, error } = await supabase.storage
        .from('chat-media')
        .createSignedUrls(needed, 3600);
      if (error || !Array.isArray(data)) {
        for (const p of needed) signedPathsRef.current.delete(p);
        return;
      }

      const updates = {};
      for (const item of data) {
        if (item?.path && item?.signedUrl) {
          updates[item.path] = item.signedUrl;
        }
      }
      if (Object.keys(updates).length > 0) {
        setMediaUrls((prev) => ({ ...prev, ...updates }));
      }
    } catch {
      for (const p of needed) signedPathsRef.current.delete(p);
    }
  }, []);

  const markRead = useCallback(async (convId) => {
    if (!supabase || !convId) return;
    try {
      await supabase.rpc('mark_conversation_read', { p_conversation_id: convId });
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
      );
      emitChatUpdated();
    } catch {
      // Non-fatal
    }
  }, []);

  const userScrolledAwayRef = useRef(false);
  const scrollTimersRef = useRef([]);
  const loadingOlderScrollRef = useRef(null);
  const chatOpenTimestampRef = useRef(0);

  const cancelScrollTimers = useCallback(() => {
    for (const id of scrollTimersRef.current) {
      clearTimeout(id);
    }
    scrollTimersRef.current = [];
  }, []);

  const scrollToBottom = useCallback((behavior = 'auto') => {
    const el = threadContainerRef.current;
    if (el) {
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll > 0) {
        try {
          el.scrollTo({ top: el.scrollHeight + 10000, behavior });
        } catch {
          el.scrollTop = el.scrollHeight + 10000;
        }
      }
    }
    if (bottomAnchorRef.current) {
      try {
        bottomAnchorRef.current.scrollIntoView({
          behavior: behavior === 'smooth' ? 'smooth' : 'auto',
          block: 'end',
          inline: 'nearest',
        });
      } catch {
        // Fallback for jsdom / older browsers
      }
    }
    setHasNewUnreadBelow(false);
  }, []);

  const triggerScrollToBottom = useCallback(
    (behavior = 'auto') => {
      cancelScrollTimers();
      isPinnedToBottomRef.current = true;
      userScrolledAwayRef.current = false;
      scrollToBottom(behavior);

      if (typeof window !== 'undefined' && window.requestAnimationFrame) {
        window.requestAnimationFrame(() => {
          if (isPinnedToBottomRef.current) {
            scrollToBottom(behavior);
          }
        });
      }

      const delays = [40, 100, 220];
      for (const d of delays) {
        const id = setTimeout(() => {
          const el = threadContainerRef.current;
          if (!el) return;
          const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (isPinnedToBottomRef.current && dist <= 80) {
            scrollToBottom(behavior);
          }
        }, d);
        scrollTimersRef.current.push(id);
      }
    },
    [scrollToBottom, cancelScrollTimers]
  );

  useEffect(() => {
    return () => {
      cancelScrollTimers();
    };
  }, [cancelScrollTimers]);

  const handleUserScrollIntent = useCallback(() => {
    const el = threadContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom > 50) {
      userScrolledAwayRef.current = true;
      isPinnedToBottomRef.current = false;
      cancelScrollTimers();
    } else {
      userScrolledAwayRef.current = false;
      isPinnedToBottomRef.current = true;
    }
  }, [cancelScrollTimers]);

  const handleThreadScroll = useCallback(() => {
    const el = threadContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom <= 50) {
      isPinnedToBottomRef.current = true;
      userScrolledAwayRef.current = false;
      setHasNewUnreadBelow(false);
    } else {
      isPinnedToBottomRef.current = false;
      userScrolledAwayRef.current = true;
      cancelScrollTimers();
    }
  }, [cancelScrollTimers]);

  const loadLatestMessages = useCallback(
    async (convId, { silent = false } = {}) => {
      if (!supabase || !convId) return;
      if (!silent) {
        setThreadLoading(true);
        setThreadError(null);
      }
      try {
        let data = null;
        let error = null;

        const resWithReply = await supabase
          .from('messages')
          .select(
            'id, conversation_id, sender_id, kind, body, sticker_id, media_path, media_w, media_h, media_bytes, media_expires_at, media_expired, saala_request_id, saala_contribution_id, saala_repayment_id, post_id, created_at, deleted_at, reply_to_message_id, reply:reply_to_message_id(id, sender_id, kind, body, media_path, media_expired, deleted_at, sender:profiles!sender_id(id, display_name, avatar_url)), reactions:message_reactions(id, emoji, user_id, created_at)'
          )
          .eq('conversation_id', convId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(CHAT_PAGE_SIZE + 1);

        if (resWithReply.error) {
          const basicRes = await supabase
            .from('messages')
            .select(
              'id, conversation_id, sender_id, kind, body, sticker_id, media_path, media_w, media_h, media_bytes, media_expires_at, media_expired, saala_request_id, saala_contribution_id, saala_repayment_id, post_id, created_at, deleted_at, reply_to_message_id, reactions:message_reactions(id, emoji, user_id, created_at)'
            )
            .eq('conversation_id', convId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(CHAT_PAGE_SIZE + 1);
          data = basicRes.data;
          error = basicRes.error;
        } else {
          data = resWithReply.data;
          error = resWithReply.error;
        }

        if (error) {
          if (!silent) {
            setThreadError(
              formatChatError(error, 'Could not load this conversation.')
            );
          }
          return;
        }

        let clearedAt = null;
        try {
          clearedAt = localStorage.getItem(`chat_cleared_${user?.id}_${convId}`);
        } catch {}
        const clearedTime = clearedAt ? new Date(clearedAt).getTime() : 0;

        const rawRows = Array.isArray(data) ? data : [];
        const rows = clearedTime > 0
          ? rawRows.filter((r) => new Date(r.created_at).getTime() > clearedTime)
          : rawRows;
        const reachedCleared = clearedTime > 0 && rawRows.some((r) => new Date(r.created_at).getTime() <= clearedTime);
        const hasMore = !reachedCleared && rawRows.length > CHAT_PAGE_SIZE;
        const page = rows.slice(0, CHAT_PAGE_SIZE).reverse();

        if (!silent) {
          setHasOlder(hasMore);
          setMessages(page);
          isPinnedToBottomRef.current = true;
          userScrolledAwayRef.current = false;
          chatOpenTimestampRef.current = Date.now();
          shouldScrollBottomOnNextRenderRef.current = true;
        } else {
          // Merge latest page smoothly without wiping older loaded history
          setMessages((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            let appendedNewFromOther = false;
            for (const row of page) {
              const existed = byId.has(row.id);
              if (!existed && row.sender_id !== user?.id) {
                appendedNewFromOther = true;
              }
              byId.set(row.id, row);
            }
            const merged = Array.from(byId.values()).sort((a, b) => {
              const tDiff =
                new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
              if (tDiff !== 0) return tDiff;
              return String(a.id).localeCompare(String(b.id));
            });

            if (appendedNewFromOther) {
              const near = isNearBottom(threadContainerRef.current);
              if (near && isPinnedToBottomRef.current) {
                isPinnedToBottomRef.current = true;
                shouldScrollBottomOnNextRenderRef.current = true;
              } else {
                setHasNewUnreadBelow(true);
              }
            }
            return merged;
          });
        }

        ensureMediaSigned(page);
        if (lastMarkedConvRef.current !== convId) {
          lastMarkedConvRef.current = convId;
        }
        markRead(convId);
      } catch (err) {
        if (!silent) {
          setThreadError(formatChatError(err, 'Could not load this conversation.'));
        }
      } finally {
        if (!silent) setThreadLoading(false);
      }
    },
    [ensureMediaSigned, markRead, user?.id]
  );

  // Switch active conversation
  useEffect(() => {
    cancelScrollTimers();
    setComposerError(null);
    setStickerPickerOpen(false);
    setHasNewUnreadBelow(false);
    setPendingMessages([]);
    setDirectWhatsappUrl('');

    if (!activeConversationId) {
      setMessages([]);
      setHasOlder(false);
      setThreadError(null);
      return;
    }

    // Always clear messages from previous chat & pin to bottom for the newly opened chat
    isPinnedToBottomRef.current = true;
    userScrolledAwayRef.current = false;
    setMessages([]);
    setHasOlder(false);
    setThreadError(null);

    loadLatestMessages(activeConversationId);
  }, [activeConversationId, loadLatestMessages, cancelScrollTimers]);

  // Swipe-to-reply draft per active conversation
  const activeReplyTarget = activeConversationId ? replyDrafts[activeConversationId] || null : null;

  const handleInitiateReply = useCallback(
    (targetMsg) => {
      if (!activeConversationId || !targetMsg) return;
      setReplyDrafts((prev) => ({
        ...prev,
        [activeConversationId]: targetMsg,
      }));
    },
    [activeConversationId]
  );

  const handleClearReplyTarget = useCallback(() => {
    if (!activeConversationId) return;
    setReplyDrafts((prev) => {
      if (!prev[activeConversationId]) return prev;
      const next = { ...prev };
      delete next[activeConversationId];
      return next;
    });
  }, [activeConversationId]);

  const handleClearChat = useCallback(
    (convId) => {
      if (!convId || !user?.id) return;
      const now = new Date().toISOString();
      try {
        localStorage.setItem(`chat_cleared_${user.id}_${convId}`, now);
      } catch {}
      if (activeConversationId === convId) {
        setMessages([]);
        setHasOlder(false);
      }
    },
    [user?.id, activeConversationId]
  );

  // Scroll anchoring when reply bar opens/closes: stays pinned if at bottom, keeps message stable if reading
  useLayoutEffect(() => {
    const container = threadContainerRef.current;
    if (!container) return;

    const wasOpen = Boolean(prevReplyTargetRef.current);
    const isOpen = Boolean(activeReplyTarget);
    prevReplyTargetRef.current = activeReplyTarget;

    if (wasOpen === isOpen) return;

    const wasAtBottom = isNearBottom(container) || isPinnedToBottomRef.current;
    if (wasAtBottom) {
      requestAnimationFrame(() => {
        scrollToBottom('auto');
      });
    }
  }, [activeReplyTarget, scrollToBottom]);

  const showJumpToast = useCallback((msg) => {
    setJumpToast(msg);
    if (jumpToastTimerRef.current) clearTimeout(jumpToastTimerRef.current);
    jumpToastTimerRef.current = setTimeout(() => {
      setJumpToast('');
    }, 2800);
  }, []);

  const handleJumpToMessage = useCallback(
    async (targetId) => {
      if (!targetId || !activeConversationId) return;

      const flashElement = (el) => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('ksl-flash-message');
        void el.offsetWidth;
        el.classList.add('ksl-flash-message');
        setTimeout(() => {
          el.classList.remove('ksl-flash-message');
        }, 1300);
      };

      const existing = document.getElementById(`msg-${targetId}`);
      if (existing) {
        flashElement(existing);
        return;
      }

      let found = false;
      let currentOldest = messages[0];
      let attempts = 0;
      const maxAttempts = 3;

      while (!found && currentOldest && attempts < maxAttempts) {
        attempts++;
        try {
          const ts = currentOldest.created_at;
          const { data, error } = await supabase
            .from('messages')
            .select(
              'id, conversation_id, sender_id, kind, body, sticker_id, media_path, media_w, media_h, media_bytes, media_expires_at, media_expired, saala_request_id, saala_contribution_id, saala_repayment_id, post_id, created_at, deleted_at, reply_to_message_id, reply:reply_to_message_id(id, sender_id, kind, body, media_path, media_expired, deleted_at, sender:profiles!sender_id(id, display_name, avatar_url)), reactions:message_reactions(id, emoji, user_id, created_at)'
            )
            .eq('conversation_id', activeConversationId)
            .or(`created_at.lt.${ts},and(created_at.eq.${ts},id.lt.${currentOldest.id})`)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(CHAT_PAGE_SIZE);

          if (error || !Array.isArray(data) || data.length === 0) {
            break;
          }

          const reversed = data.slice().reverse();
          currentOldest = reversed[0];

          setMessages((prev) => {
            const ids = new Set(prev.map((m) => m.id));
            const toAdd = reversed.filter((m) => !ids.has(m.id));
            return [...toAdd, ...prev];
          });
          ensureMediaSigned(reversed);

          if (reversed.some((m) => m.id === targetId)) {
            found = true;
            setTimeout(() => {
              const newlyRendered = document.getElementById(`msg-${targetId}`);
              if (newlyRendered) {
                flashElement(newlyRendered);
              }
            }, 100);
            break;
          }
        } catch {
          break;
        }
      }

      if (!found) {
        showJumpToast('Original message is too far back');
      }
    },
    [activeConversationId, messages, ensureMediaSigned, showJumpToast]
  );

  const messagesById = useMemo(() => {
    const map = {};
    for (const m of messages) {
      if (m.id) map[m.id] = m;
    }
    return map;
  }, [messages]);

  const showToast = showJumpToast;

  // Load custom quick reactions on mount / user change
  useEffect(() => {
    if (!user?.id || !supabase) return;
    let cancelled = false;

    async function loadQuickReactions() {
      try {
        const { data, error } = await supabase.rpc('get_my_quick_reactions');
        if (!cancelled && !error && Array.isArray(data) && data.length === 4) {
          setQuickReactions(data);
        }
      } catch {}
    }

    loadQuickReactions();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Save customized quick reactions
  const handleSaveQuickReactions = useCallback(
    async (newSlots) => {
      if (!user?.id || !supabase || !Array.isArray(newSlots) || newSlots.length !== 4) return;
      setSavingQuickReactions(true);
      try {
        const { data, error } = await supabase.rpc('set_my_quick_reactions', {
          p_emojis: newSlots,
        });
        if (error) throw error;
        setQuickReactions(Array.isArray(data) ? data : newSlots);
        showToast('Quick reactions saved');
      } catch (err) {
        throw new Error(err?.message || 'Could not save quick reactions');
      } finally {
        setSavingQuickReactions(false);
      }
    },
    [user?.id, showToast]
  );

  // Toggle reaction with optimistic update and rollback
  const handleToggleReaction = useCallback(
    async (targetMsg, emoji) => {
      if (!user?.id || !targetMsg?.id) return;

      const messageId = targetMsg.id;
      let previousReactions = [];

      // Optimistic in-place update (no scroll jump!)
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;

          const raw = Array.isArray(m.reactions) ? [...m.reactions] : [];
          previousReactions = raw;

          const existingIdx = raw.findIndex((r) => r.user_id === user.id);

          if (existingIdx !== -1) {
            if (raw[existingIdx].emoji === emoji) {
              // Same emoji: remove
              raw.splice(existingIdx, 1);
            } else {
              // Different emoji: update
              raw[existingIdx] = {
                ...raw[existingIdx],
                emoji,
                created_at: new Date().toISOString(),
              };
            }
          } else {
            // New reaction: add
            raw.push({
              id: `opt-${Date.now()}`,
              message_id: messageId,
              user_id: user.id,
              emoji,
              created_at: new Date().toISOString(),
            });
          }

          return {
            ...m,
            reactions: raw,
          };
        })
      );

      try {
        const { error } = await supabase.rpc('toggle_message_reaction', {
          p_message_id: messageId,
          p_emoji: emoji,
        });

        if (error) {
          // Rollback
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, reactions: previousReactions } : m))
          );
          showToast(formatChatError(error, 'Could not update reaction'));
        }
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: previousReactions } : m))
        );
        showToast(err?.message || 'Could not update reaction');
      }
    },
    [user?.id, showToast]
  );

  // Open reaction details sheet
  const handleOpenReactionDetails = useCallback(
    async (targetMsg) => {
      if (!targetMsg?.id) return;
      setDetailsSheetState({
        open: true,
        message: targetMsg,
        reactionsDetail: [],
        loading: true,
      });

      try {
        const { data, error } = await supabase.rpc('get_message_reactions_detail', {
          p_message_id: targetMsg.id,
        });

        if (!error && Array.isArray(data)) {
          setDetailsSheetState((prev) => ({
            ...prev,
            reactionsDetail: data,
            loading: false,
          }));
        } else {
          setDetailsSheetState((prev) => ({
            ...prev,
            loading: false,
          }));
        }
      } catch {
        setDetailsSheetState((prev) => ({
          ...prev,
          loading: false,
        }));
      }
    },
    []
  );

  // Fetch WhatsApp link if active conversation is a 1:1 chat
  useEffect(() => {
    let active = true;
    async function fetchDirectContact() {
      if (
        !supabase ||
        !activeConversation ||
        activeConversation.type !== 'direct' ||
        !activeConversation.other_user_id
      ) {
        setDirectWhatsappUrl('');
        return;
      }

      try {
        const { data, error } = await supabase.rpc('get_member_contact', {
          target: activeConversation.other_user_id,
        });
        if (!active || error || !data) {
          setDirectWhatsappUrl('');
          return;
        }
        const row = Array.isArray(data) ? data[0] : data;
        setDirectWhatsappUrl(buildWhatsAppUrl(row?.phone_e164 || ''));
      } catch {
        if (active) setDirectWhatsappUrl('');
      }
    }

    fetchDirectContact();
    return () => {
      active = false;
    };
  }, [activeConversation]);

  // Scroll to bottom right after new messages render
  useEffect(() => {
    if (shouldScrollBottomOnNextRenderRef.current) {
      shouldScrollBottomOnNextRenderRef.current = false;
      triggerScrollToBottom('auto');
    }
  }, [messages, pendingMessages, triggerScrollToBottom]);

  // Scroll anchoring when older messages are loaded into the thread
  useLayoutEffect(() => {
    if (loadingOlderScrollRef.current && threadContainerRef.current) {
      const { prevHeight, prevTop } = loadingOlderScrollRef.current;
      const container = threadContainerRef.current;
      const heightDiff = container.scrollHeight - prevHeight;
      if (heightDiff > 0) {
        container.scrollTop = prevTop + heightDiff;
      }
      loadingOlderScrollRef.current = null;
    }
  }, [messages]);

  // Keep scroll pinned to bottom as dynamic media URLs, stickers, Saala cards or shared posts hydrate
  // ONLY if the user is already pinned at the bottom!
  useEffect(() => {
    const el = threadContainerRef.current;
    if (!el || loadingOlder) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isPinnedToBottomRef.current && distanceFromBottom <= 50 && Object.keys(mediaUrls).length > 0) {
      scrollToBottom('auto');
    }
  }, [mediaUrls, loadingOlder, scrollToBottom]);

  useEffect(() => {
    const el = threadContainerRef.current;
    if (!el || loadingOlder) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isPinnedToBottomRef.current && distanceFromBottom <= 50 && Object.keys(stickerUrls).length > 0) {
      scrollToBottom('auto');
    }
  }, [stickerUrls, loadingOlder, scrollToBottom]);

  useEffect(() => {
    const el = threadContainerRef.current;
    if (!el || loadingOlder) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isPinnedToBottomRef.current && distanceFromBottom <= 50 && Object.keys(saalaCardsById).length > 0) {
      scrollToBottom('auto');
    }
  }, [saalaCardsById, loadingOlder, scrollToBottom]);

  useEffect(() => {
    const el = threadContainerRef.current;
    if (!el || loadingOlder) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isPinnedToBottomRef.current && distanceFromBottom <= 50 && Object.keys(sharedPostsById).length > 0) {
      scrollToBottom('auto');
    }
  }, [sharedPostsById, loadingOlder, scrollToBottom]);

  // Observe inner content container so dynamic image/sticker/font expansions keep bottom pinned
  // ONLY if the user is actively at the bottom
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const el = messagesWrapperRef.current;
    if (!el) return undefined;

    const observer = new ResizeObserver(() => {
      const container = threadContainerRef.current;
      if (!container || loadingOlder) return;
      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      if (isPinnedToBottomRef.current && distanceFromBottom <= 50) {
        scrollToBottom('auto');
      }
    });

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [loadingOlder, scrollToBottom]);

  // Realtime subscription + visibilitychange reconnect + 30s fallback polling
  useEffect(() => {
    if (!supabase || !user?.id) return undefined;

    let convChannel = null;
    let msgChannel = null;
    let saalaChannel = null;

    setRealtimeState('CONNECTING');

    try {
      saalaChannel = supabase
        .channel(`ksl-chat-saala-${user.id}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'saala_requests' },
          (payload) => {
            const updated = payload?.new;
            if (!updated?.id) return;
            setSaalaCardsById((prev) => {
              if (!prev[updated.id]) return prev;
              return {
                ...prev,
                [updated.id]: {
                  ...prev[updated.id],
                  confirmed_paise: updated.confirmed_paise,
                  repaid_paise: updated.repaid_paise,
                  status: updated.status,
                  due_date: updated.due_date,
                },
              };
            });
          }
        )
        .subscribe();

      convChannel = supabase
        .channel(`ksl-chat-list-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'messages' },
          () => {
            loadConversations({ silent: true });
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setRealtimeState('SUBSCRIBED');
          } else if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            setRealtimeState('RECONNECTING');
          }
        });

      if (activeConversationId) {
        msgChannel = supabase
          .channel(`ksl-chat-thread-${activeConversationId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter: `conversation_id=eq.${activeConversationId}`,
            },
            (payload) => {
              const incoming = payload?.new;
              if (!incoming?.id) return;

              let clearedAt = null;
              try {
                clearedAt = localStorage.getItem(`chat_cleared_${user?.id}_${activeConversationId}`);
              } catch {}
              if (clearedAt && new Date(incoming.created_at).getTime() <= new Date(clearedAt).getTime()) {
                return;
              }

              const container = threadContainerRef.current;
              const wasNear = isNearBottom(container);
              const fromMe = incoming.sender_id === user.id;

              setMessages((prev) => {
                if (prev.some((m) => m.id === incoming.id)) return prev;
                return [...prev, incoming];
              });

              ensureMediaSigned([incoming]);

              if (fromMe || (wasNear && isPinnedToBottomRef.current)) {
                isPinnedToBottomRef.current = true;
                shouldScrollBottomOnNextRenderRef.current = true;
                markRead(activeConversationId);
              } else {
                setHasNewUnreadBelow(true);
              }

              touchConversationMessage(
                incoming.conversation_id,
                incoming.kind === 'text'
                  ? incoming.body
                  : incoming.kind === 'sticker'
                  ? 'Sticker'
                  : incoming.kind === 'image'
                  ? 'Photo'
                  : incoming.kind === 'video'
                  ? 'Video'
                  : 'Message',
                incoming.kind
              );
            }
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'messages',
              filter: `conversation_id=eq.${activeConversationId}`,
            },
            (payload) => {
              const updated = payload?.new;
              if (!updated?.id) return;
              setMessages((prev) =>
                prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
              );
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'message_reactions',
            },
            (payload) => {
              const { eventType, new: newRow, old: oldRow } = payload;
              const targetMsgId = newRow?.message_id || oldRow?.message_id;
              if (!targetMsgId) return;

              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== targetMsgId) return m;
                  let raw = Array.isArray(m.reactions) ? [...m.reactions] : [];

                  if (eventType === 'INSERT') {
                    if (
                      !raw.some(
                        (r) =>
                          r.id === newRow.id ||
                          (r.user_id === newRow.user_id && r.emoji === newRow.emoji)
                      )
                    ) {
                      raw.push(newRow);
                    }
                  } else if (eventType === 'UPDATE') {
                    raw = raw.map((r) =>
                      r.id === newRow.id || r.user_id === newRow.user_id
                        ? { ...r, ...newRow }
                        : r
                    );
                  } else if (eventType === 'DELETE') {
                    raw = raw.filter(
                      (r) =>
                        r.id !== oldRow.id &&
                        !(oldRow.user_id && r.user_id === oldRow.user_id)
                    );
                  }

                  return {
                    ...m,
                    reactions: raw,
                  };
                })
              );
            }
          )
          .subscribe();
      }
    } catch {
      setRealtimeState('RECONNECTING');
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadConversations({ silent: true });
        if (activeConversationId) {
          loadLatestMessages(activeConversationId, { silent: true });
        }
      }
    };

    const onSaalaUpdated = () => {
      loadConversations({ silent: true });
      const ids = messages
        .filter((m) => m.kind === 'saala_card' && m.saala_request_id)
        .map((m) => m.saala_request_id);
      if (ids.length > 0) loadSaalaCards(ids);
      if (activeConversationId) {
        loadLatestMessages(activeConversationId, { silent: true });
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('ksl:saala-updated', onSaalaUpdated);

    const fallbackInterval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      loadConversations({ silent: true });
      if (activeConversationId) {
        loadLatestMessages(activeConversationId, { silent: true });
      }
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('ksl:saala-updated', onSaalaUpdated);
      window.clearInterval(fallbackInterval);
      if (convChannel) supabase.removeChannel(convChannel).catch(() => {});
      if (msgChannel) supabase.removeChannel(msgChannel).catch(() => {});
      if (saalaChannel) supabase.removeChannel(saalaChannel).catch(() => {});
    };
  }, [
    activeConversationId,
    user?.id,
    loadConversations,
    loadLatestMessages,
    ensureMediaSigned,
    markRead,
  ]);

  async function handleLoadOlder() {
    if (!supabase || !activeConversationId || loadingOlder || messages.length === 0) {
      return;
    }

    const oldest = messages[0];
    const container = threadContainerRef.current;
    if (!container) return;

    cancelScrollTimers();
    isPinnedToBottomRef.current = false;
    userScrolledAwayRef.current = true;
    setLoadingOlder(true);

    loadingOlderScrollRef.current = {
      prevHeight: container.scrollHeight,
      prevTop: container.scrollTop,
    };
    try {
      const ts = oldest.created_at;
      let data = null;
      let error = null;

      const resWithReply = await supabase
        .from('messages')
        .select(
          'id, conversation_id, sender_id, kind, body, sticker_id, media_path, media_w, media_h, media_bytes, media_expires_at, media_expired, saala_request_id, saala_contribution_id, saala_repayment_id, post_id, created_at, deleted_at, reply_to_message_id, reply:reply_to_message_id(id, sender_id, kind, body, media_path, media_expired, deleted_at, sender:profiles!sender_id(id, display_name, avatar_url)), reactions:message_reactions(id, emoji, user_id, created_at)'
        )
        .eq('conversation_id', activeConversationId)
        .or(`created_at.lt.${ts},and(created_at.eq.${ts},id.lt.${oldest.id})`)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(CHAT_PAGE_SIZE + 1);

      if (resWithReply.error) {
        const basicRes = await supabase
          .from('messages')
          .select(
            'id, conversation_id, sender_id, kind, body, sticker_id, media_path, media_w, media_h, media_bytes, media_expires_at, media_expired, saala_request_id, saala_contribution_id, saala_repayment_id, post_id, created_at, deleted_at, reply_to_message_id, reactions:message_reactions(id, emoji, user_id, created_at)'
          )
          .eq('conversation_id', activeConversationId)
          .or(`created_at.lt.${ts},and(created_at.eq.${ts},id.lt.${oldest.id})`)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(CHAT_PAGE_SIZE + 1);
        data = basicRes.data;
        error = basicRes.error;
      } else {
        data = resWithReply.data;
        error = resWithReply.error;
      }

      if (error) {
        setComposerError(
          formatChatError(error, 'Could not load older messages.')
        );
        return;
      }

      const rawRows = Array.isArray(data) ? data : [];
      let clearedAt = null;
      try {
        clearedAt = localStorage.getItem(`chat_cleared_${user?.id}_${activeConversationId}`);
      } catch {}
      const clearedTime = clearedAt ? new Date(clearedAt).getTime() : 0;

      const rows = clearedTime > 0
        ? rawRows.filter((r) => new Date(r.created_at).getTime() > clearedTime)
        : rawRows;
      const reachedCleared = clearedTime > 0 && rawRows.some((r) => new Date(r.created_at).getTime() <= clearedTime);
      const more = !reachedCleared && rawRows.length > CHAT_PAGE_SIZE;
      const olderPage = rows.slice(0, CHAT_PAGE_SIZE).reverse();

      setHasOlder(more);
      if (olderPage.length > 0) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const uniqueOlder = olderPage.filter((m) => !existingIds.has(m.id));
          return [...uniqueOlder, ...prev];
        });
        ensureMediaSigned(olderPage);

        requestAnimationFrame(() => {
          if (container) {
            const newScrollHeight = container.scrollHeight;
            container.scrollTop += newScrollHeight - prevScrollHeight;
          }
        });
      }
    } catch (err) {
      setComposerError(formatChatError(err, 'Could not load older messages.'));
    } finally {
      setLoadingOlder(false);
    }
  }

  function addPendingMessage(localMsg) {
    isPinnedToBottomRef.current = true;
    setPendingMessages((prev) => [...prev, localMsg]);
    shouldScrollBottomOnNextRenderRef.current = true;
  }

  function updatePendingMessage(localId, patch) {
    setPendingMessages((prev) =>
      prev.map((m) => (m._localId === localId ? { ...m, ...patch } : m))
    );
  }

  function removePendingMessage(localId) {
    setPendingMessages((prev) => prev.filter((m) => m._localId !== localId));
  }

  async function executeTextOrStickerSend({
    localId,
    convId,
    payload,
    stickerLabel,
  }) {
    if (!supabase || !user?.id || !convId) return;
    try {
      validateChatMessagePayload(payload);

      const messageId = crypto.randomUUID();
      const row = {
        id: messageId,
        conversation_id: convId,
        sender_id: user.id,
        kind: payload.kind,
        body: payload.body ?? null,
        sticker_id: payload.sticker_id ?? null,
        reply_to_message_id: payload.reply_to_message_id ?? null,
      };

      let inserted = null;
      let error = null;

      try {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('send_chat_message', {
          p_conversation_id: convId,
          p_kind: payload.kind,
          p_body: payload.body ?? null,
          p_sticker_id: payload.sticker_id ?? null,
          p_reply_to_message_id: payload.reply_to_message_id ?? null,
          p_client_message_id: messageId,
        });
        if (!rpcErr && rpcData) {
          inserted = rpcData;
        } else if (rpcErr) {
          error = rpcErr;
        }
      } catch (err) {
        error = err;
      }

      if (!inserted && (!error || error.message?.includes('function') || error.code === 'PGRST202')) {
        const { data: insData, error: insErr } = await supabase
          .from('messages')
          .insert(row)
          .select(
            'id, conversation_id, sender_id, kind, body, sticker_id, media_path, media_w, media_h, media_bytes, media_expires_at, media_expired, created_at, deleted_at, reply_to_message_id'
          )
          .single();
        if (insErr) {
          error = insErr;
        } else {
          inserted = insData;
          error = null;
        }
      }

      if (error) {
        const formatted = formatChatError(error, 'Could not send message.');
        updatePendingMessage(localId, {
          _status: 'failed',
          _error: formatted.message,
          _retryPayload: payload,
          _stickerLabel: stickerLabel,
        });
        return;
      }

      removePendingMessage(localId);
      setMessages((prev) =>
        prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
      );
      shouldScrollBottomOnNextRenderRef.current = true;
      markRead(convId);
      touchConversationMessage(
        convId,
        payload.kind === 'text' ? payload.body : (stickerLabel || 'Sticker'),
        payload.kind
      );
      loadConversations({ silent: true });
    } catch (err) {
      const formatted = formatChatError(err, 'Could not send message.');
      updatePendingMessage(localId, {
        _status: 'failed',
        _error: formatted.message,
        _retryPayload: payload,
        _stickerLabel: stickerLabel,
      });
    }
  }

  async function handleSendText(e) {
    if (e) e.preventDefault();
    if (!activeConversationId || !user?.id) return;
    setComposerError(null);

    const trimmed = draftText.trim();
    if (!trimmed) return;
    if (draftText.length > CHAT_BODY_MAX_LENGTH) {
      setComposerError({
        message: `Messages must be ${CHAT_BODY_MAX_LENGTH} characters or less.`,
        code: 'LEN',
      });
      return;
    }

    const replyTarget = activeReplyTarget;
    const replyId = replyTarget?.id || null;

    const payload = { kind: 'text', body: trimmed, reply_to_message_id: replyId };
    setDraftText('');
    handleClearReplyTarget();

    touchConversationMessage(activeConversationId, trimmed, 'text');

    const localId = `local-${crypto.randomUUID()}`;
    addPendingMessage({
      _localId: localId,
      _status: 'sending',
      _convId: activeConversationId,
      sender_id: user.id,
      kind: 'text',
      body: trimmed,
      reply_to_message_id: replyId,
      reply_sender_name: replyTarget?.senderName,
      reply_body: replyTarget?.previewText,
      reply_kind: replyTarget?.kind,
      created_at: new Date().toISOString(),
    });

    await executeTextOrStickerSend({
      localId,
      convId: activeConversationId,
      payload,
    });
  }

  async function handleSelectSticker(sticker) {
    if (!activeConversationId || !user?.id || !sticker?.id) return;
    setComposerError(null);
    setStickerPickerOpen(false);

    const replyTarget = activeReplyTarget;
    const replyId = replyTarget?.id || null;

    const payload = { kind: 'sticker', sticker_id: sticker.id, reply_to_message_id: replyId };
    handleClearReplyTarget();

    touchConversationMessage(activeConversationId, sticker.label || 'Sticker', 'sticker');
    const localId = `local-${crypto.randomUUID()}`;
    addPendingMessage({
      _localId: localId,
      _status: 'sending',
      _convId: activeConversationId,
      sender_id: user.id,
      kind: 'sticker',
      sticker_id: sticker.id,
      sticker_label: sticker.label,
      reply_to_message_id: replyId,
      reply_sender_name: replyTarget?.senderName,
      reply_body: replyTarget?.previewText,
      reply_kind: replyTarget?.kind,
      created_at: new Date().toISOString(),
    });

    await executeTextOrStickerSend({
      localId,
      convId: activeConversationId,
      payload,
      stickerLabel: sticker.label,
    });
  }

  async function executeMediaSend({ localId, convId, prepared }) {
    if (!supabase || !user?.id || !convId || !prepared) return;

    const { kind, blob, mimeType, extension, width, height, sizeBytes } = prepared;
    const messageId = crypto.randomUUID();
    const storagePath = `${convId}/${messageId}.${extension}`;

    try {
      const { error: upErr } = await supabase.storage
        .from('chat-media')
        .upload(storagePath, blob, {
          contentType: mimeType,
          cacheControl: '3600',
          upsert: false,
        });

      if (upErr) {
        const formatted = formatChatError(upErr, 'Could not upload media.');
        updatePendingMessage(localId, {
          _status: 'failed',
          _error: formatted.message,
          _retryMedia: prepared,
        });
        return;
      }

      const expiresIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const row = {
        id: messageId,
        conversation_id: convId,
        sender_id: user.id,
        kind,
        media_path: storagePath,
        media_w: width || null,
        media_h: height || null,
        media_bytes: sizeBytes,
        media_expires_at: expiresIso,
        reply_to_message_id: prepared.reply_to_message_id ?? null,
      };

      let inserted = null;
      let insErr = null;

      try {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('send_chat_message', {
          p_conversation_id: convId,
          p_kind: kind,
          p_media_path: storagePath,
          p_media_w: width || null,
          p_media_h: height || null,
          p_media_bytes: sizeBytes,
          p_reply_to_message_id: prepared.reply_to_message_id ?? null,
          p_client_message_id: messageId,
        });
        if (!rpcErr && rpcData) {
          inserted = rpcData;
        } else if (rpcErr) {
          insErr = rpcErr;
        }
      } catch (err) {
        insErr = err;
      }

      if (!inserted && (!insErr || insErr.message?.includes('function') || insErr.code === 'PGRST202')) {
        const { data: insData, error: directErr } = await supabase
          .from('messages')
          .insert(row)
          .select(
            'id, conversation_id, sender_id, kind, body, sticker_id, media_path, media_w, media_h, media_bytes, media_expires_at, media_expired, created_at, deleted_at, reply_to_message_id'
          )
          .single();
        if (directErr) {
          insErr = directErr;
        } else {
          inserted = insData;
          insErr = null;
        }
      }

      if (insErr) {
        await supabase.storage.from('chat-media').remove([storagePath]).catch(() => {});
        const formatted = formatChatError(insErr, 'Could not send media message.');
        updatePendingMessage(localId, {
          _status: 'failed',
          _error: formatted.message,
          _retryMedia: prepared,
        });
        return;
      }

      if (prepared.previewUrl && storagePath) {
        // Pre-populate mediaUrls with the crisp local preview so there is zero flash or wait
        setMediaUrls((prev) => ({
          ...prev,
          [storagePath]: prepared.previewUrl,
        }));
      }

      removePendingMessage(localId);
      setMessages((prev) =>
        prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
      );
      ensureMediaSigned([inserted]);
      shouldScrollBottomOnNextRenderRef.current = true;
      markRead(convId);
      touchConversationMessage(convId, kind === 'video' ? 'Video' : 'Photo', kind);
      loadConversations({ silent: true });
    } catch (err) {
      await supabase.storage.from('chat-media').remove([storagePath]).catch(() => {});
      const formatted = formatChatError(err, 'Could not send media message.');
      updatePendingMessage(localId, {
        _status: 'failed',
        _error: formatted.message,
        _retryMedia: prepared,
      });
    }
  }

  function handleAttachButtonClick() {
    setComposerError(null);
    let seen = false;
    try {
      seen = localStorage.getItem(MEDIA_NOTICE_KEY) === '1';
    } catch {
      seen = false;
    }

    if (!seen) {
      setShow30DayModal(true);
    } else {
      mediaInputRef.current?.click();
    }
  }

  function handleConfirm30DayNotice() {
    try {
      localStorage.setItem(MEDIA_NOTICE_KEY, '1');
    } catch {
      // Non-fatal
    }
    setShow30DayModal(false);
    mediaInputRef.current?.click();
  }

  async function handleMediaFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConversationId || !user?.id) return;

    setComposerError(null);
    setUploadingMedia(true);

    try {
      const { mediaType } = validateChatMediaFile(file);

      let prepared;
      if (mediaType === 'image') {
        const compressed = await compressChatImage(file);
        prepared = {
          kind: 'image',
          blob: compressed.blob,
          mimeType: compressed.mimeType,
          extension: compressed.extension,
          width: compressed.width,
          height: compressed.height,
          sizeBytes: compressed.sizeBytes,
          previewUrl: compressed.previewUrl,
        };
      } else {
        const meta = await readVideoDurationSeconds(file);
        validateVideoDuration(meta.duration);
        const rawExt = String(file.name || '').split('.').pop()?.toLowerCase();
        const extension = ['mp4', 'webm', 'mov'].includes(rawExt) ? rawExt : 'mp4';
        prepared = {
          kind: 'video',
          blob: file,
          mimeType: file.type || 'video/mp4',
          extension,
          width: meta.width && meta.width > 0 ? Math.round(meta.width) : null,
          height: meta.height && meta.height > 0 ? Math.round(meta.height) : null,
          sizeBytes: file.size,
          previewUrl: URL.createObjectURL(file),
        };
      }

      const replyTarget = activeReplyTarget;
      const replyId = replyTarget?.id || null;
      handleClearReplyTarget();

      prepared.reply_to_message_id = replyId;

      const localId = `local-${crypto.randomUUID()}`;
      addPendingMessage({
        _localId: localId,
        _status: 'sending',
        _convId: activeConversationId,
        _localPreviewUrl: prepared.previewUrl,
        sender_id: user.id,
        kind: prepared.kind,
        media_w: prepared.width,
        media_h: prepared.height,
        media_bytes: prepared.sizeBytes,
        reply_to_message_id: replyId,
        reply_sender_name: replyTarget?.senderName,
        reply_body: replyTarget?.previewText,
        reply_kind: replyTarget?.kind,
        created_at: new Date().toISOString(),
      });

      setUploadingMedia(false);
      await executeMediaSend({
        localId,
        convId: activeConversationId,
        prepared,
      });
    } catch (err) {
      setUploadingMedia(false);
      setComposerError(formatChatError(err, 'Could not prepare this media file.'));
    }
  }

  async function handleRetryFailed(failedMsg) {
    if (!failedMsg?._localId || !failedMsg._convId) return;
    updatePendingMessage(failedMsg._localId, {
      _status: 'sending',
      _error: null,
    });

    if (failedMsg._retryMedia) {
      await executeMediaSend({
        localId: failedMsg._localId,
        convId: failedMsg._convId,
        prepared: failedMsg._retryMedia,
      });
    } else if (failedMsg._retryPayload) {
      await executeTextOrStickerSend({
        localId: failedMsg._localId,
        convId: failedMsg._convId,
        payload: failedMsg._retryPayload,
        stickerLabel: failedMsg._stickerLabel,
      });
    }
  }

  function handleDismissFailed(localId) {
    const target = pendingMessages.find((m) => m._localId === localId);
    if (target?._retryMedia?.previewUrl) {
      URL.revokeObjectURL(target._retryMedia.previewUrl);
    }
    removePendingMessage(localId);
  }

  async function handleConfirmDeleteMessage() {
    if (!supabase || !deleteTarget?.id || deletingMessage) return;
    setDeletingMessage(true);
    try {
      const { data: removedPath, error } = await supabase.rpc(
        'delete_my_message',
        { p_message_id: deleteTarget.id }
      );
      if (error) {
        setComposerError(formatChatError(error, 'Could not delete this message.'));
        return;
      }

      if (removedPath) {
        await supabase.storage
          .from('chat-media')
          .remove([removedPath])
          .catch(() => {});
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === deleteTarget.id
            ? {
                ...m,
                deleted_at: new Date().toISOString(),
                body: null,
                sticker_id: null,
                media_path: null,
                media_expired: true,
              }
            : m
        )
      );
      setDeleteTarget(null);
      loadConversations({ silent: true });
      emitChatUpdated();
    } catch (err) {
      setComposerError(formatChatError(err, 'Could not delete this message.'));
    } finally {
      setDeletingMessage(false);
    }
  }

  // Merge DB messages with optimistic/failed local messages for the open chat
  const combinedMessages = useMemo(() => {
    const minePending = pendingMessages.filter(
      (p) => p._convId === activeConversationId
    );
    return [...messages, ...minePending];
  }, [messages, pendingMessages, activeConversationId]);

  // Sticker lookup by id for label accessibility
  const stickerById = useMemo(() => {
    const map = {};
    for (const s of stickers) map[s.id] = s;
    return map;
  }, [stickers]);

  const isGroup = activeConversation?.type === 'group';
  const groupAvatar = activeConversation?.avatar_url || activeConversation?.group_avatar_url || null;

  const resolvedName = useMemo(() => {
    if (!activeConversation) return { displayName: 'Chat', realName: null, isCustom: false };
    if (isGroup) {
      return {
        displayName: activeConversation.name || (activeConversation.circle_id ? 'Circle Group' : 'KSL Kutumba Samithi'),
        realName: null,
        isCustom: false,
      };
    }
    return getDisplayName(activeConversation.other_user_id, activeConversation.other_display_name);
  }, [activeConversation, isGroup, getDisplayName]);

  const activeTitle = resolvedName.displayName;
  const activeRealName = resolvedName.isCustom ? resolvedName.realName : null;

  // Open either group info sheet or 1:1 contact profile sheet with resilient fallbacks
  const handleOpenHeaderInfo = useCallback(async () => {
    if (isGroup) {
      setGroupInfoOpen(true);
      return;
    }

    // 1. Direct hit from activeConversation
    if (activeConversation?.other_user_id) {
      setContactInfoUser({
        id: activeConversation.other_user_id,
        display_name: activeConversation.other_display_name || activeTitle,
        avatar_url: activeConversation.other_avatar_url || null,
      });
      return;
    }

    // 2. Derive from recent messages in this conversation
    const otherMsg = messages.find((m) => m.sender_id && m.sender_id !== user?.id);
    if (otherMsg?.sender_id) {
      const p = profileMap[otherMsg.sender_id];
      setContactInfoUser({
        id: otherMsg.sender_id,
        display_name: p?.display_name || activeTitle,
        avatar_url: p?.avatar_url || null,
      });
      return;
    }

    // 3. Fallback: query conversation_members table directly
    if (supabase && activeConversationId && user?.id) {
      try {
        const { data } = await supabase
          .from('conversation_members')
          .select('user_id')
          .eq('conversation_id', activeConversationId)
          .neq('user_id', user.id)
          .maybeSingle();

        if (data?.user_id) {
          const p = profileMap[data.user_id];
          setContactInfoUser({
            id: data.user_id,
            display_name: p?.display_name || activeTitle,
            avatar_url: p?.avatar_url || null,
          });
        }
      } catch {
        // Non-fatal
      }
    }
  }, [
    isGroup,
    activeConversation,
    activeTitle,
    messages,
    user?.id,
    profileMap,
    activeConversationId,
  ]);

  // Mobile chat thread uses full remaining viewport height while keeping keyboard-safe sizing
  const mobileThreadHeightStyle =
    activeConversationId && viewportHeight
      ? { height: `${viewportHeight}px` }
      : undefined;

  return (
    <section
      ref={sectionRef}
      className={
        activeConversationId
          ? 'fixed inset-0 z-30 flex flex-col bg-[var(--ksl-bg)] overflow-hidden lg:static lg:h-[calc(100dvh-6.25rem)] lg:grid lg:grid-cols-12 lg:gap-5 min-w-0'
          : 'h-[calc(100dvh-9.5rem)] md:h-[calc(100dvh-6.25rem)] flex flex-col lg:grid lg:grid-cols-12 lg:gap-5 min-w-0'
      }
      style={
        activeConversationId &&
        typeof window !== 'undefined' &&
        window.innerWidth < 1024
          ? mobileThreadHeightStyle
          : undefined
      }
    >
      {/* Conversation List Pane: always shown on desktop (lg+), or on phone when no :id */}
      <div
        className={`${
          activeConversationId ? 'hidden lg:flex' : 'flex'
        } lg:col-span-4 xl:col-span-4 flex-col h-full min-h-0 min-w-0`}
      >
        <ChatConversationList
          conversations={conversations}
          loading={convsLoading}
          error={convsError}
          activeConversationId={activeConversationId}
          currentUserId={user?.id}
          nicknames={nicknames}
          onSelectConversation={(convId) => navigate(`/chat/${convId}`)}
          onRetry={() => loadConversations()}
        />
      </div>

      {/* Chat Thread Pane */}
      <div
        className={`${
          activeConversationId ? 'flex' : 'hidden lg:flex'
        } lg:col-span-8 xl:col-span-8 flex-col h-full min-h-0 min-w-0 bg-[var(--ksl-surface)] lg:rounded-2xl border-0 lg:border border-[var(--ksl-border)] shadow-ksl-sm overflow-hidden`}
      >
        {!activeConversationId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 bg-[var(--ksl-bg)]">
            <EmptyState
              illustration="chat"
              title="Pick a conversation"
              description="Open the KSL Kutumba Samithi group chat or start a private 1:1 chat with any active member."
              className="border-none bg-transparent shadow-none"
              action={
                conversations[0]?.id ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/chat/${conversations[0].id}`)}
                    className={getButtonClasses({ variant: 'primary' })}
                  >
                    Open{' '}
                    {conversations[0].type === 'group'
                      ? 'KSL Kutumba Samithi'
                      : conversations[0].other_display_name}
                  </button>
                ) : null
              }
            />
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header className="shrink-0 px-3 sm:px-5 py-2 sm:py-2.5 border-b border-[var(--ksl-border)] bg-[var(--ksl-surface)] flex items-center justify-between gap-2 min-w-0 safe-top sticky top-0 z-20">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <Link
                  to="/chat"
                  aria-label="Back to chats"
                  className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </Link>

                <button
                  type="button"
                  onClick={handleOpenHeaderInfo}
                  className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer hover:opacity-90 active:opacity-75 transition-opacity"
                  aria-label={isGroup ? 'Open group info' : `Open ${activeTitle}'s profile`}
                >
                  {isGroup ? (
                    groupAvatar ? (
                      <img
                        src={groupAvatar}
                        alt={activeTitle}
                        className="w-10 h-10 rounded-full object-cover shrink-0 shadow-ksl-sm"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-media)] flex items-center justify-center shrink-0 shadow-ksl-sm"
                      >
                        <Users className="w-5 h-5" aria-hidden="true" />
                      </div>
                    )
                  ) : (
                    <div className="shrink-0 pointer-events-none">
                      <Avatar
                        src={activeConversation?.other_avatar_url}
                        name={activeTitle}
                        sizeClass="w-10 h-10 text-sm"
                      />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 overflow-hidden max-w-full">
                    <div className="flex items-center gap-2 min-w-0 max-w-full">
                      <h2 className="font-semibold text-sm sm:text-base text-[var(--ksl-text-primary)] truncate">
                        {activeTitle}
                      </h2>
                    </div>
                    <p className="text-[11px] text-[var(--ksl-text-muted)] truncate">
                      {isGroup
                        ? 'Tap here for group info'
                        : 'Tap here for contact info'}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 touch-auto">
                <ThemeToggleButton className="lg:hidden" />
                {realtimeState === 'RECONNECTING' ? (
                  <Badge variant="warn" icon={WifiOff}>
                    <span role="status">Reconnecting...</span>
                  </Badge>
                ) : null}

                {!isGroup && directWhatsappUrl ? (
                  <a
                    href={directWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Call on WhatsApp"
                    className="min-w-[44px] min-h-[44px] px-3 py-2 rounded-xl bg-[var(--ksl-whatsapp)] hover:bg-[var(--ksl-whatsapp-hover)] text-[var(--ksl-on-whatsapp)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-ksl-sm transition-colors"
                  >
                    <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span className="hidden min-[380px]:inline">Call</span>
                  </a>
                ) : null}
              </div>
            </header>

            {/* Message History Area */}
            <div className="relative flex-1 min-h-0 flex flex-col ksl-chat-wallpaper">
              <div
                ref={threadContainerRef}
                onScroll={handleThreadScroll}
                onWheel={handleUserScrollIntent}
                onTouchMove={handleUserScrollIntent}
                className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3"
              >
                {hasOlder && !threadLoading ? (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={handleLoadOlder}
                      className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] hover:bg-[var(--ksl-surface-muted)] text-xs font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5 shadow-ksl-sm cursor-pointer transition-colors"
                    >
                      {loadingOlder ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
                          <span>Loading older...</span>
                        </>
                      ) : (
                        <>
                          <ChevronUp className="w-5 h-5" aria-hidden="true" />
                          <span>Load older</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : null}

                {threadLoading && combinedMessages.length === 0 ? (
                  <div className="py-16 flex items-center justify-center gap-3 text-sm text-[var(--ksl-text-secondary)]">
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
                    <span>Loading messages...</span>
                  </div>
                ) : threadError ? (
                  <div
                    role="alert"
                    className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-5 text-center space-y-3 text-sm text-[var(--ksl-danger-text)]"
                  >
                    <p className="font-semibold break-words">{threadError.message}</p>
                    {threadError.code ? (
                      <p className="text-[11px] opacity-80">Code: {threadError.code}</p>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => loadLatestMessages(activeConversationId)}
                      className={getButtonClasses({ variant: 'danger', size: 'sm' })}
                    >
                      Try again
                    </button>
                  </div>
                ) : combinedMessages.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-2">
                    <p className="text-sm font-bold text-[var(--ksl-text-primary)]">
                      No messages here yet
                    </p>
                    <p className="text-xs text-[var(--ksl-text-secondary)]">
                      Say Namaskara or drop a KSL sticker below!
                    </p>
                  </div>
                ) : (
                  <div ref={messagesWrapperRef} className="space-y-3">
                    {combinedMessages.map((msg, idx) => {
                      const prev = idx > 0 ? combinedMessages[idx - 1] : null;
                      const dayKey = getISTDateKey(msg.created_at);
                      const prevDayKey = prev ? getISTDateKey(prev.created_at) : '';
                      const showDateDivider = dayKey && dayKey !== prevDayKey;

                      const showSenderHeader =
                        !prev ||
                        showDateDivider ||
                        prev.kind === 'saala_card' ||
                        prev.kind === 'system' ||
                        prev.sender_id !== msg.sender_id;

                      const senderProfile = profileMap[msg.sender_id];
                      const rawSenderName =
                        senderProfile?.display_name?.trim() || 'KSL Friend';
                      const senderAvatarUrl = senderProfile?.avatar_url || '';
                      const resolvedSender = resolveDisplayName(
                        msg.sender_id,
                        rawSenderName,
                        nicknames
                      );
                      const senderName = resolvedSender.displayName;

                      const stickerInfo = msg.sticker_id
                        ? stickerById[msg.sticker_id]
                        : null;
                      const resolvedStickerUrl = msg.sticker_id
                        ? stickerUrls[msg.sticker_id] ||
                          (stickerInfo?.storage_path?.startsWith('/')
                            ? stickerInfo.storage_path
                            : '')
                        : '';

                      const resolvedMediaUrl =
                        msg._localPreviewUrl ||
                        (msg.media_path ? mediaUrls[msg.media_path] || '' : '');

                      const resolvedOrig = msg.reply_to_message_id
                        ? messagesById[msg.reply_to_message_id] || msg.reply || null
                        : null;

                      const quoteThumbnail = resolvedOrig?.media_path
                        ? mediaUrls[resolvedOrig.media_path]
                        : msg.reply_media_path
                        ? mediaUrls[msg.reply_media_path]
                        : null;

                      return (
                        <SwipeToReplyRow
                          key={msg.id || msg._localId}
                          message={msg}
                          isMine={msg.sender_id === user?.id}
                          onReply={handleInitiateReply}
                          isOverlayOpen={isOverlayOpen}
                        >
                          <div
                            id={`msg-${msg.id || msg._localId}`}
                            className="space-y-3 min-w-0 transition-colors duration-300 rounded-2xl"
                          >
                            {showDateDivider ? (
                              <div className="flex justify-center py-1">
                                <span className="px-3 py-1 rounded-full bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] text-[11px] font-bold text-[var(--ksl-text-secondary)] ksl-num">
                                  {formatChatDateDivider(msg.created_at)}
                                </span>
                              </div>
                            ) : null}

                            <ChatMessageBubble
                              message={{
                                ...msg,
                                reply: msg.reply || resolvedOrig,
                                sticker_label: msg.sticker_label || stickerInfo?.label,
                                reactions: msg.reactions || [],
                              }}
                              currentUserId={user?.id}
                              isMine={msg.sender_id === user?.id}
                              isGroup={Boolean(isGroup)}
                              showSenderHeader={showSenderHeader}
                              senderName={senderName}
                              senderAvatarUrl={senderAvatarUrl}
                              stickerUrl={resolvedStickerUrl}
                              mediaUrl={resolvedMediaUrl}
                              quoteThumbnailUrl={quoteThumbnail}
                              nicknames={nicknames}
                              saalaCard={
                                msg.saala_request_id
                                  ? saalaCardsById[msg.saala_request_id] || null
                                  : null
                              }
                              postShareCard={
                                msg.post_id ? sharedPostsById[msg.post_id] || null : null
                              }
                              onOpenSenderProfile={(uid, sName, sAvatar) =>
                                setContactInfoUser({
                                  id: uid,
                                  display_name: sName,
                                  avatar_url: sAvatar,
                                })
                              }
                              onLendSaala={(card) => setLendModalReq(card)}
                              onOpenImage={(url) => setLightboxUrl(url)}
                              onRequestDelete={(target) => setDeleteTarget(target)}
                              onRetryFailed={handleRetryFailed}
                              onDismissFailed={handleDismissFailed}
                              onJumpToMessage={handleJumpToMessage}
                              onMediaLoad={() => {
                                const el = threadContainerRef.current;
                                if (!el || loadingOlder) return;
                                const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                                if (isPinnedToBottomRef.current && distanceFromBottom <= 50) {
                                  scrollToBottom('auto');
                                }
                              }}
                              onReply={handleInitiateReply}
                              onTriggerReactionBar={(targetMsg, rect) =>
                                setFloatingBarState({ open: true, message: targetMsg, targetRect: rect })
                              }
                              onOpenReactionDetails={(targetMsg) => handleOpenReactionDetails(targetMsg)}
                              isOverlayOpen={isOverlayOpen}
                            />
                          </div>
                        </SwipeToReplyRow>
                      );
                    })}
                  </div>
                )}
                <div ref={bottomAnchorRef} className="h-px w-full shrink-0" aria-hidden="true" />
              </div>

              {hasNewUnreadBelow ? (
                <button
                  type="button"
                  onClick={() => {
                    scrollToBottom('smooth');
                    if (activeConversationId) markRead(activeConversationId);
                  }}
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 min-h-[44px] px-4 py-2 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-xs font-bold inline-flex items-center gap-1.5 shadow-ksl-md cursor-pointer"
                >
                  <ArrowDown className="w-5 h-5" aria-hidden="true" />
                  <span>New messages</span>
                </button>
              ) : null}
            </div>

            {/* Sticker Picker Panel */}
            <StickerPickerPanel
              open={stickerPickerOpen}
              currentUserId={user?.id}
              packs={stickerPacks}
              stickers={stickers}
              stickerUrls={stickerUrls}
              loading={stickersLoading}
              onSelectSticker={handleSelectSticker}
              onClose={() => setStickerPickerOpen(false)}
              onStickersUpdated={loadStickers}
            />

            {/* Swipe-to-Reply Draft Bar */}
            <ReplyBar
              replyTarget={activeReplyTarget}
              onCancel={handleClearReplyTarget}
              currentUserId={user?.id}
              nicknames={nicknames}
              inputRef={composerRef}
            />

            {/* Composer Error Banner */}
            {composerError ? (
              <div
                role="alert"
                className="shrink-0 mx-3 mb-2 rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-[var(--ksl-danger-text)]"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{composerError.message}</p>
                    {composerError.code ? (
                      <p className="text-[10px] opacity-80">Code: {composerError.code}</p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerError(null)}
                  aria-label="Dismiss error"
                  className="min-w-[44px] min-h-[44px] -my-1 -mr-1 rounded-xl flex items-center justify-center text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-border)]/40 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            ) : null}

            {/* Keyboard-Safe Bottom Composer */}
            <form
              onSubmit={handleSendText}
              className="shrink-0 border-t border-[var(--ksl-border)] bg-[var(--ksl-surface)] px-2.5 sm:px-4 py-2 safe-bottom"
            >
              <input
                ref={mediaInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={handleMediaFileSelected}
              />

              <div className="flex items-end gap-2 min-w-0">
                <button
                  type="button"
                  onClick={handleAttachButtonClick}
                  disabled={uploadingMedia}
                  aria-label="Attach photo or video"
                  title="Attach photo or video (kept for 30 days)"
                  className="min-w-[44px] min-h-[44px] rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] hover:bg-[var(--ksl-surface-hover)] text-[var(--ksl-text-primary)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  {uploadingMedia ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" />
                  ) : (
                    <Paperclip className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setStickerPickerOpen((v) => !v)}
                  aria-label={stickerPickerOpen ? 'Hide stickers' : 'Open stickers'}
                  aria-expanded={stickerPickerOpen}
                  className={`min-w-[44px] min-h-[44px] rounded-2xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    stickerPickerOpen
                      ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                      : 'bg-[var(--ksl-surface-muted)] border-[var(--ksl-border)] hover:bg-[var(--ksl-surface-hover)] text-[var(--ksl-text-primary)]'
                  }`}
                >
                  <Smile className="w-5 h-5" />
                </button>

                <textarea
                  ref={composerRef}
                  rows={1}
                  maxLength={CHAT_BODY_MAX_LENGTH}
                  aria-label="Type a message"
                  placeholder="Type a message..."
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onFocus={() => {
                    setStickerPickerOpen(false);
                    const el = threadContainerRef.current;
                    const dist = el ? el.scrollHeight - el.scrollTop - el.clientHeight : 0;
                    if (isPinnedToBottomRef.current || dist <= 80) {
                      isPinnedToBottomRef.current = true;
                      setTimeout(() => {
                        scrollToBottom('auto');
                      }, 80);
                      setTimeout(() => {
                        scrollToBottom('auto');
                      }, 260);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      !e.shiftKey &&
                      typeof window !== 'undefined' &&
                      window.innerWidth >= 768
                    ) {
                      e.preventDefault();
                      handleSendText();
                    }
                  }}
                  className="flex-1 min-w-0 min-h-[44px] max-h-28 px-3.5 py-2.5 rounded-2xl bg-[var(--ksl-bg)] border border-[var(--ksl-border-strong)] focus:border-[var(--ksl-accent)] focus:ring-2 focus:ring-[var(--ksl-accent-soft)] focus:outline-none text-base text-[var(--ksl-text-primary)] placeholder:text-[var(--ksl-text-muted)] resize-none leading-snug transition-colors"
                />

                <button
                  type="submit"
                  disabled={!draftText.trim()}
                  aria-label="Send message"
                  className="min-w-[44px] min-h-[44px] px-3.5 rounded-2xl bg-[var(--ksl-accent)] hover:bg-[var(--ksl-accent-hover)] disabled:opacity-45 text-[var(--ksl-on-accent)] font-bold inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-ksl-sm"
                >
                  <Send className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* First-Time 30-Day Media Expiry Notice Dialog */}
      {show30DayModal && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--ksl-overlay)] p-4 touch-none"
              role="dialog"
              aria-modal="true"
              aria-labelledby="chat-media-notice-title"
              onTouchMove={(e) => {
                if (e.target === e.currentTarget) e.preventDefault();
              }}
            >
              <div className="w-full max-w-sm rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-sheet p-5 sm:p-6 space-y-4 touch-auto overscroll-contain">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)] flex items-center justify-center shrink-0">
                    <Info className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3
                      id="chat-media-notice-title"
                      className="text-base font-semibold text-[var(--ksl-text-primary)]"
                    >
                      Chat media note
                    </h3>
                    <p className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed">
                      Chat photos and videos are deleted after 30 days to keep storage
                      free for everyone. (Videos max 30s &amp; 8 MB.)
                    </p>
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShow30DayModal(false)}
                    className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm30DayNotice}
                    className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                  >
                    Choose photo or video
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {/* Fullscreen Image Lightbox */}
      {lightboxUrl && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[70] bg-[var(--ksl-lightbox)] flex flex-col items-center justify-center p-4 touch-none"
              role="dialog"
              aria-modal="true"
              aria-label="Full photo preview"
              onClick={() => setLightboxUrl('')}
              onTouchMove={(e) => {
                if (e.target === e.currentTarget) e.preventDefault();
              }}
            >
              <button
                type="button"
                onClick={() => setLightboxUrl('')}
                aria-label="Close photo preview"
                className="self-end min-w-[44px] min-h-[44px] rounded-full bg-[var(--ksl-on-media)]/15 hover:bg-[var(--ksl-on-media)]/25 text-[var(--ksl-on-media)] flex items-center justify-center mb-3 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <img
                src={lightboxUrl}
                alt="Full chat photo"
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[82dvh] object-contain rounded-2xl"
              />
            </div>,
            document.body
          )
        : null}

      {/* Delete Own Message Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this message?"
        message="This will remove the message (and any attached photo or video) for everyone in this chat."
        confirmLabel="Delete message"
        danger
        busy={deletingMessage}
        onCancel={() => {
          if (!deletingMessage) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDeleteMessage}
      />

      {/* Saala Lend Amount Step from Chat Card */}
      <SaalaLendModal
        open={Boolean(lendModalReq)}
        request={lendModalReq}
        onClose={() => setLendModalReq(null)}
        onContinue={(req, amountPaise) => {
          setLendModalReq(null);
          setSaalaPayState({
            open: true,
            request: req,
            amountPaise,
          });
        }}
      />

      {/* Existing Pay Screen (UPI link / QR / Cash fallback) reused for Lending */}
      <SettleUpSheet
        open={saalaPayState.open}
        currentUserId={user?.id}
        participants={
          saalaPayState.request
            ? [
                {
                  user_id: saalaPayState.request.borrower_id,
                  display_name: saalaPayState.request.borrower_name || 'KSL Friend',
                },
              ]
            : []
        }
        initialAmountPaise={saalaPayState.amountPaise}
        saalaConfig={
          saalaPayState.request
            ? {
                kind: 'contribution',
                requestId: saalaPayState.request.id,
                targetUserId: saalaPayState.request.borrower_id,
                targetName: saalaPayState.request.borrower_name || 'KSL Friend',
                reason: saalaPayState.request.reason || '',
                amountEditable: false,
                subtitle: `Saala contribution · ${saalaPayState.request.reason || ''}`,
              }
            : null
        }
        onClose={() =>
          setSaalaPayState({ open: false, request: null, amountPaise: null })
        }
        onSaved={() => {
          const reqId = saalaPayState.request?.id;
          setSaalaPayState({ open: false, request: null, amountPaise: null });
          if (reqId) loadSaalaCards([reqId]);
          if (activeConversationId) {
            loadLatestMessages(activeConversationId, { silent: true });
          }
          loadConversations({ silent: true });
        }}
      />

      {/* WhatsApp-style Group Info Sheet */}
      {isGroup ? (
        <ErrorBoundary fallback={null}>
          <GroupInfoSheet
            open={groupInfoOpen}
            conversation={activeConversation}
            nicknames={nicknames}
            onClose={() => setGroupInfoOpen(false)}
            onOpenContactInfo={(target, fallbackName, fallbackAvatar) => {
              if (target && typeof target === 'object') {
                setContactInfoUser({
                  id: target.id,
                  display_name: target.display_name || fallbackName || 'KSL Member',
                  avatar_url: target.avatar_url || fallbackAvatar || null,
                });
              } else {
                setContactInfoUser({
                  id: target,
                  display_name: fallbackName || 'KSL Member',
                  avatar_url: fallbackAvatar || null,
                });
              }
            }}
            onConversationUpdated={(updatedConv) => {
              setConversations((prev) =>
                prev.map((c) => (c.id === updatedConv.id ? { ...c, ...updatedConv } : c))
              );
            }}
            onViewImage={(url) => setLightboxUrl(url)}
            onClearChat={handleClearChat}
          />
        </ErrorBoundary>
      ) : null}

      {/* WhatsApp-style Contact Info Sheet (for 1:1 chat or member tap in group) */}
      <ErrorBoundary fallback={null}>
        <ContactInfoSheet
          open={Boolean(contactInfoUser)}
          userId={contactInfoUser?.id}
          conversationId={!isGroup ? activeConversationId : null}
          fallbackName={contactInfoUser?.display_name || 'KSL Member'}
          fallbackAvatarUrl={contactInfoUser?.avatar_url || null}
          nicknames={nicknames}
          onClose={() => setContactInfoUser(null)}
          onOpenDirectChat={handleOpenDirectChatWithUser}
          onViewImage={(url) => setLightboxUrl(url)}
          onClearChat={handleClearChat}
        />
      </ErrorBoundary>

      {/* Floating Reaction Bar on long-press or desktop react */}
      <FloatingReactionBar
        isOpen={floatingBarState.open}
        onClose={() =>
          setFloatingBarState({ open: false, message: null, targetRect: null })
        }
        targetRect={floatingBarState.targetRect}
        message={floatingBarState.message}
        quickReactions={quickReactions}
        myEmoji={
          floatingBarState.message
            ? aggregateReactions(floatingBarState.message.reactions, user?.id).myEmoji
            : null
        }
        onReact={(emoji) => handleToggleReaction(floatingBarState.message, emoji)}
        onOpenMorePicker={() =>
          setEmojiPickerState({ open: true, message: floatingBarState.message })
        }
        onReply={handleInitiateReply}
        onRequestDelete={(msg) => setDeleteTarget(msg)}
        canDelete={
          floatingBarState.message?.sender_id === user?.id &&
          !floatingBarState.message?._status
        }
      />

      {/* Code-split Full Emoji Picker Sheet */}
      <Suspense fallback={null}>
        {emojiPickerState.open ? (
          <EmojiPickerSheet
            isOpen={emojiPickerState.open}
            onClose={() => setEmojiPickerState({ open: false, message: null })}
            quickReactions={quickReactions}
            onSelectEmoji={(emoji) =>
              handleToggleReaction(emojiPickerState.message, emoji)
            }
            onSaveQuickReactions={handleSaveQuickReactions}
            isSavingQuickReactions={savingQuickReactions}
          />
        ) : null}
      </Suspense>

      {/* Reaction Details Sheet */}
      <ReactionDetailsSheet
        isOpen={detailsSheetState.open}
        onClose={() =>
          setDetailsSheetState({
            open: false,
            message: null,
            reactionsDetail: [],
            loading: false,
          })
        }
        message={detailsSheetState.message}
        currentUserId={user?.id}
        reactionsDetail={detailsSheetState.reactionsDetail}
        isLoading={detailsSheetState.loading}
        onRemoveMyReaction={(emoji) =>
          handleToggleReaction(detailsSheetState.message, emoji)
        }
      />

      {/* Calm toast feedback when jumping to message */}
      {jumpToast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--ksl-surface)] text-[var(--ksl-text-primary)] border border-[var(--ksl-border)] text-xs font-semibold shadow-ksl-lg transition-all animate-in fade-in slide-in-from-bottom-2 select-none"
        >
          <span>{jumpToast}</span>
        </div>
      ) : null}
    </section>
  );
}
