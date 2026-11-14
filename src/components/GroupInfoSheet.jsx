import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Edit2,
  ExternalLink,
  Info,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import ConfirmDialog from './ConfirmDialog';
import PhotoCropModal from './PhotoCropModal';
import { Badge, SheetModal, getButtonClasses } from './ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';
import { compressAvatarImage } from '../lib/imageCompression';
import { resolveDisplayName } from '../lib/nicknameHelpers';
import { supabase } from '../lib/supabase';

export default function GroupInfoSheet({
  open,
  conversation,
  nicknames = {},
  onClose,
  onOpenContactInfo,
  onConversationUpdated,
  onViewImage,
  onClearChat,
}) {
  const { user } = useAuth();
  const fileInputRef = useRef(null);

  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const convId = conversation?.id;
  const isCircleGroup = Boolean(conversation?.circle_id);
  const defaultGroupName = isCircleGroup
    ? conversation?.name || 'Circle Group'
    : conversation?.name || 'KSL Kutumba Samithi';
  const defaultGroupDesc =
    conversation?.description ||
    (isCircleGroup
      ? 'KSL friend circle hangout & chat'
      : 'Official group chat for everyone in Kumaraswamy Layout');
  const defaultGroupAvatar =
    conversation?.avatar_url || conversation?.group_avatar_url || null;

  const [groupName, setGroupName] = useState(() => conversation?.name || defaultGroupName);
  const [groupDesc, setGroupDesc] = useState(() => conversation?.description || defaultGroupDesc);
  const [groupAvatarUrl, setGroupAvatarUrl] = useState(() => defaultGroupAvatar);

  const [editingDetails, setEditingDetails] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !conversation) return;
    setGroupName(conversation.name || defaultGroupName);
    setGroupDesc(conversation.description || defaultGroupDesc);
    setGroupAvatarUrl(conversation.avatar_url || conversation.group_avatar_url || null);
    setEditingDetails(false);
    setError(null);
  }, [open, conversation, defaultGroupName, defaultGroupDesc]);

  // Load group members
  useEffect(() => {
    if (!open || !convId || !supabase) return;
    let active = true;

    async function loadMembers() {
      setLoadingMembers(true);
      try {
        // 1. Query conversation_members joined with profiles via foreign key
        const { data: convMembers, error: cmErr } = await supabase
          .from('conversation_members')
          .select('user_id, last_read_at, profiles!user_id(id, display_name, avatar_url, bio, role, is_blocked)')
          .eq('conversation_id', convId);

        if (!active) return;

        if (!cmErr && Array.isArray(convMembers) && convMembers.length > 0) {
          const list = convMembers
            .map((cm) => (Array.isArray(cm?.profiles) ? cm.profiles[0] : cm?.profiles))
            .filter((p) => p && p.id && !p.is_blocked);
          if (list.length > 0) {
            setMembers(list);
            setLoadingMembers(false);
            return;
          }
        }

        // 2. Fallback for main group: fetch from get_members_directory or profiles
        const { data: dirData, error: dirErr } = await supabase.rpc('get_members_directory');
        if (!active) return;
        if (!dirErr && Array.isArray(dirData) && dirData.length > 0) {
          const list = dirData.filter((d) => d && d.id);
          if (list.length > 0) {
            setMembers(list);
            setLoadingMembers(false);
            return;
          }
        }

        const { data: profData } = await supabase
          .from('profiles')
          .select('id, display_name, avatar_url, bio, role')
          .in('role', ['member', 'admin'])
          .eq('is_blocked', false)
          .order('display_name', { ascending: true });

        if (!active) return;
        const fallbackList = Array.isArray(profData) ? profData.filter((p) => p && p.id) : [];
        setMembers(fallbackList);
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoadingMembers(false);
      }
    }

    loadMembers();
    return () => {
      active = false;
    };
  }, [open, convId]);

  // Compute filtered members unconditionally (never place hook after early return)
  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const safeMembers = Array.isArray(members) ? members : [];
    if (!q) return safeMembers;
    return safeMembers.filter((m) => {
      if (!m || typeof m !== 'object') return false;
      const nameInfo = resolveDisplayName(m.id, m.display_name, nicknames);
      const dName = String(nameInfo?.displayName || '').toLowerCase();
      const rName = String(nameInfo?.realName || '').toLowerCase();
      return dName.includes(q) || rName.includes(q);
    });
  }, [members, memberSearch, nicknames]);

  if (!open) return null;

  function handlePhotoSelected(e) {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;
    setError(null);
    setCropFile(file);
  }

  async function handleApplyCroppedPhoto(croppedFile) {
    if (!croppedFile || !supabase || !convId) return;
    setError(null);
    setUploadingPhoto(true);

    try {
      const compressed = await compressAvatarImage(croppedFile);
      const safeUid = user?.id || (await supabase.auth.getUser())?.data?.user?.id;
      if (!safeUid) {
        throw new Error('Please sign in to update the group photo.');
      }

      // Storage policy on "avatars" requires: (storage.foldername(name))[1] = auth.uid()::text
      const path = `${safeUid}/group_${convId}_${Date.now()}.${compressed.extension}`;

      // Upload to public "avatars" bucket
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, compressed.blob, {
          contentType: compressed.mimeType,
          cacheControl: '3600',
          upsert: true,
        });

      if (upErr) {
        console.error('Group photo storage upload failed:', upErr);
        throw new Error(upErr.message || 'Could not upload group photo. Please try a different photo.');
      }

      const { data: pubData } = supabase.storage
        .from('avatars')
        .getPublicUrl(path);
      const finalUrl = pubData?.publicUrl ? `${pubData.publicUrl}?t=${Date.now()}` : '';

      if (!finalUrl) {
        throw new Error('Could not get photo public URL.');
      }

      const safeName = (groupName || conversation?.name || defaultGroupName || 'KSL Group').trim().slice(0, 80);
      const safeDesc = (groupDesc !== undefined ? groupDesc : conversation?.description) || null;

      // 1. Try RPC update_group_info first (SECURITY DEFINER)
      let rpcSucceeded = false;
      try {
        const { error: rpcErr } = await supabase.rpc('update_group_info', {
          p_conversation_id: convId,
          p_name: safeName,
          p_description: safeDesc,
          p_avatar_url: finalUrl,
        });
        if (!rpcErr) {
          rpcSucceeded = true;
        } else {
          console.warn('update_group_info RPC returned error:', rpcErr);
        }
      } catch (err) {
        console.warn('update_group_info RPC exception:', err);
      }

      // 2. Direct update fallback if RPC wasn't available
      if (!rpcSucceeded) {
        try {
          const { error: directErr } = await supabase
            .from('conversations')
            .update({ avatar_url: finalUrl })
            .eq('id', convId);
          if (directErr) {
            console.warn('Direct update conversations failed:', directErr);
          }
        } catch (err) {
          console.warn('Direct update conversations exception:', err);
        }
      }

      setGroupAvatarUrl(finalUrl);
      onConversationUpdated?.({ id: convId, avatar_url: finalUrl });
    } catch (err) {
      console.error('handleApplyCroppedPhoto error:', err);
      setError(err?.message || 'Could not update group photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleRemoveGroupAvatar() {
    if (!convId || !supabase) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const safeName = (groupName || conversation?.name || defaultGroupName || 'KSL Group').trim().slice(0, 80);
      const safeDesc = (groupDesc !== undefined ? groupDesc : conversation?.description) || null;

      let rpcSucceeded = false;
      try {
        const { error: rpcErr } = await supabase.rpc('update_group_info', {
          p_conversation_id: convId,
          p_name: safeName,
          p_description: safeDesc,
          p_avatar_url: null,
        });
        if (!rpcErr) rpcSucceeded = true;
      } catch (err) {
        console.warn('update_group_info RPC exception:', err);
      }

      if (!rpcSucceeded) {
        await supabase
          .from('conversations')
          .update({ avatar_url: null })
          .eq('id', convId);
      }

      setGroupAvatarUrl(null);
      onConversationUpdated?.({ id: convId, avatar_url: null });
    } catch (err) {
      console.error('handleRemoveGroupAvatar error:', err);
      setError(err?.message || 'Could not remove group photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveDetails(e) {
    e.preventDefault();
    if (!convId || !supabase) return;
    const cleanName = editName.trim().slice(0, 80);
    const cleanDesc = editDesc.trim().slice(0, 300);

    if (!cleanName) {
      setError('Group name cannot be blank.');
      return;
    }

    setSavingDetails(true);
    setError(null);
    try {
      // 1. Try RPC update_group_info first (SECURITY DEFINER)
      let rpcSucceeded = false;
      try {
        const { error: rpcErr } = await supabase.rpc('update_group_info', {
          p_conversation_id: convId,
          p_name: cleanName,
          p_description: cleanDesc,
          p_avatar_url: groupAvatarUrl,
        });
        if (!rpcErr) {
          rpcSucceeded = true;
        } else {
          console.warn('update_group_info RPC returned error:', rpcErr);
        }
      } catch (err) {
        console.warn('update_group_info RPC exception:', err);
      }

      // 2. Direct update fallback
      if (!rpcSucceeded) {
        try {
          const { error: directErr } = await supabase
            .from('conversations')
            .update({
              name: cleanName,
              description: cleanDesc,
            })
            .eq('id', convId);
          if (directErr) {
            console.warn('Direct update conversations failed:', directErr);
          }
        } catch (err) {
          console.warn('Direct update conversations exception:', err);
        }
      }

      setGroupName(cleanName);
      setGroupDesc(cleanDesc);
      setEditingDetails(false);
      onConversationUpdated?.({ id: convId, name: cleanName, description: cleanDesc });
    } catch (err) {
      setError(err?.message || 'Could not update group details.');
    } finally {
      setSavingDetails(false);
    }
  }

  return (
    <>
      <SheetModal
        open={open}
        maxWidthClass="sm:max-w-lg"
        titleId="group-info-title"
        title="Group Info"
        subtitle={`${members.length} member${members.length === 1 ? '' : 's'}`}
        onClose={onClose}
      >
        <div className="space-y-5">
          {error ? (
            <div
              role="alert"
              className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--ksl-danger-text)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words font-medium">{error}</span>
            </div>
          ) : null}

        {/* Group Avatar & Big Photo */}
        <div className="flex flex-col items-center gap-3 pt-1 pb-3 border-b border-[var(--ksl-border)]">
          <div className="relative group">
            <button
              type="button"
              onClick={() => groupAvatarUrl && onViewImage?.(groupAvatarUrl)}
              aria-label="View group photo"
              className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center p-1 bg-gradient-to-tr from-[var(--ksl-accent)] to-[var(--ksl-border-strong)] shadow-lg overflow-hidden ${
                groupAvatarUrl ? 'cursor-pointer hover:scale-105 transition-transform' : 'cursor-default'
              }`}
            >
              {groupAvatarUrl ? (
                <img
                  src={groupAvatarUrl}
                  alt={groupName}
                  className="w-full h-full object-cover rounded-full"
                />
              ) : (
                <div className="w-full h-full rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] flex items-center justify-center">
                  <Users className="w-12 h-12" aria-hidden="true" />
                </div>
              )}
            </button>

            {/* Change group photo button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPhoto}
              aria-label="Change group photo"
              className="absolute bottom-0 right-0 p-2.5 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-md hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              {uploadingPhoto ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelected}
              className="hidden"
            />
          </div>

          {/* Action links under avatar */}
          <div className="flex items-center gap-3 pt-0.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPhoto}
              className="text-xs font-semibold text-[var(--ksl-accent-text)] hover:underline cursor-pointer"
            >
              {groupAvatarUrl ? 'Change photo' : 'Add photo'}
            </button>
            {groupAvatarUrl && (
              <button
                type="button"
                onClick={handleRemoveGroupAvatar}
                disabled={uploadingPhoto}
                className="text-xs text-[var(--ksl-danger-text)] hover:underline cursor-pointer"
              >
                Remove icon
              </button>
            )}
          </div>

          <div className="text-center space-y-1 min-w-0 max-w-full px-2">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <h3 className="text-xl font-bold text-[var(--ksl-text-primary)] break-words">
                {groupName}
              </h3>
              <Badge variant="teal">
                {isCircleGroup ? 'Circle' : 'Everyone'}
              </Badge>
            </div>
            <p className="text-xs text-[var(--ksl-text-secondary)]">
              {isCircleGroup
                ? 'Circle group hangout & chat'
                : 'Main group for all active KSL members'}
            </p>
          </div>

          {/* Edit details toggle */}
          {!editingDetails ? (
            <button
              type="button"
              onClick={() => {
                setEditName(groupName);
                setEditDesc(groupDesc);
                setEditingDetails(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--ksl-border-strong)] bg-[var(--ksl-surface-muted)] text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:border-[var(--ksl-accent)] transition-colors cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
              <span>Edit name &amp; description</span>
            </button>
          ) : (
            <form onSubmit={handleSaveDetails} className="w-full max-w-sm space-y-3 pt-2 text-left">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ksl-text-primary)]">
                  Group Name
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ksl-accent)] bg-[var(--ksl-surface)] text-sm font-semibold text-[var(--ksl-text-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ksl-text-primary)]">
                  Description / Purpose
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="What is this group about?"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ksl-border-strong)] bg-[var(--ksl-surface)] text-xs text-[var(--ksl-text-primary)] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingDetails(false)}
                  disabled={savingDetails}
                  className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDetails}
                  className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                >
                  {savingDetails ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Group Description Card */}
        {groupDesc && !editingDetails ? (
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[var(--ksl-text-muted)] uppercase tracking-wider">
              Description
            </p>
            <div className="p-3.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] text-xs sm:text-sm text-[var(--ksl-text-primary)] leading-relaxed">
              <p className="break-words">{groupDesc}</p>
            </div>
          </div>
        ) : null}

        {/* Group Members List Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[var(--ksl-text-muted)] uppercase tracking-wider">
              Members &bull; {members.length}
            </p>
          </div>

          {members.length > 5 ? (
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search group members..."
                className="w-full pl-9 pr-3 py-1.5 text-base sm:text-xs rounded-xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-primary)] focus:outline-none"
              />
            </div>
          ) : null}

          {loadingMembers && members.length === 0 ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--ksl-text-secondary)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--ksl-accent-text)]" />
              <span>Loading members...</span>
            </div>
          ) : filteredMembers.length === 0 ? (
            <p className="text-xs text-[var(--ksl-text-muted)] py-4 text-center">
              No matching members found.
            </p>
          ) : (
            <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] divide-y divide-[var(--ksl-border)]">
              {filteredMembers.map((m) => {
                const nameInfo = resolveDisplayName(m.id, m.display_name, nicknames);
                const isMe = m.id === user?.id;

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenContactInfo?.(m.id, nameInfo.displayName, m.avatar_url)}
                    className="w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={m.avatar_url}
                        name={nameInfo.displayName}
                        sizeClass="w-9 h-9 text-xs"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-semibold text-xs sm:text-sm text-[var(--ksl-text-primary)] truncate">
                            {nameInfo.displayName}
                          </p>
                          {isMe ? (
                            <span className="text-[10px] font-bold text-[var(--ksl-accent-text)] bg-[var(--ksl-accent-soft)] px-1.5 py-0.2 rounded-full">
                              You
                            </span>
                          ) : null}
                        </div>
                        {nameInfo.isCustom ? (
                          <p className="text-[11px] text-[var(--ksl-text-muted)] truncate">
                            {nameInfo.realName}
                          </p>
                        ) : m.bio ? (
                          <p className="text-[11px] text-[var(--ksl-text-muted)] truncate">
                            {m.bio}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant={m.role === 'admin' ? 'amber' : 'teal'}>
                        {formatRoleLabel(m.role || 'member')}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Chat management actions */}
          <div className="pt-2 border-t border-[var(--ksl-border)]">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="w-full flex items-center justify-center gap-2 p-3 rounded-xl border border-[var(--ksl-danger-border)] text-xs font-semibold text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Clear chat for my account</span>
            </button>
          </div>
        </div>
      </div>
      </SheetModal>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear chat for your account?"
        message="This will clear all messages in this group from your device and account view. Other members will still see their messages."
        confirmLabel="Clear chat"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearChat?.(convId);
          onClose?.();
        }}
      />

      {/* WhatsApp-style Circular Crop & Resize Modal */}
      <PhotoCropModal
        open={Boolean(cropFile)}
        file={cropFile}
        title="Adjust group photo"
        onClose={() => setCropFile(null)}
        onConfirm={handleApplyCroppedPhoto}
      />
    </>
  );
}

