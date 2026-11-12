import { useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHAT_MAX_CUSTOM_STICKERS,
  formatChatError,
  validateStickerFile,
} from '../lib/chatHelpers';
import { compressStickerImage } from '../lib/imageCompression';
import { supabase } from '../lib/supabase';

export default function StickerPickerPanel({
  open,
  currentUserId,
  packs,
  stickers,
  stickerUrls,
  loading,
  onSelectSticker,
  onClose,
  onStickersUpdated,
}) {
  const fileInputRef = useRef(null);
  const [activePackTab, setActivePackTab] = useState('builtin-0');
  const [manageMode, setManageMode] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);

  if (!open) return null;

  const builtinPacks = packs.filter((p) => p.is_builtin);
  const myPack = packs.find((p) => !p.is_builtin && p.owner_id === currentUserId);
  const myCustomStickers = stickers.filter((s) => s.uploaded_by === currentUserId);

  const tabs = [
    ...builtinPacks.map((p, idx) => ({
      key: `builtin-${idx}`,
      packId: p.id,
      label: p.name,
      isMine: false,
    })),
    {
      key: 'mine',
      packId: myPack?.id || null,
      label: `My stickers (${myCustomStickers.length}/${CHAT_MAX_CUSTOM_STICKERS})`,
      isMine: true,
    },
  ];

  const currentTab = tabs.find((t) => t.key === activePackTab) || tabs[0];
  const visibleStickers = currentTab?.isMine
    ? myCustomStickers
    : stickers.filter((s) => s.pack_id === currentTab?.packId);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !supabase || !currentUserId) return;

    setError(null);
    if (myCustomStickers.length >= CHAT_MAX_CUSTOM_STICKERS) {
      setError({
        message: `You already have ${CHAT_MAX_CUSTOM_STICKERS} custom stickers. Delete one before uploading another.`,
        code: 'STICKER_CAP',
      });
      return;
    }

    setUploading(true);
    let uploadedPath = null;
    try {
      validateStickerFile(file);
      const compressed = await compressStickerImage(file);
      if (compressed.previewUrl) {
        URL.revokeObjectURL(compressed.previewUrl);
      }

      const { data: packId, error: packErr } = await supabase.rpc(
        'get_or_create_my_sticker_pack'
      );
      if (packErr || !packId) {
        setError(formatChatError(packErr, 'Could not prepare your sticker pack.'));
        return;
      }

      const fileName = `${crypto.randomUUID()}.${compressed.extension}`;
      const path = `${currentUserId}/${fileName}`;
      const { error: uploadErr } = await supabase.storage
        .from('stickers')
        .upload(path, compressed.blob, {
          contentType: compressed.mimeType,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadErr) {
        setError(formatChatError(uploadErr, 'Could not upload sticker image.'));
        return;
      }
      uploadedPath = path;

      const baseLabel = String(file.name || 'Sticker')
        .replace(/\.[^.]+$/, '')
        .trim()
        .slice(0, 40) || 'My Sticker';

      const { error: insertErr } = await supabase.from('stickers').insert({
        pack_id: packId,
        label: baseLabel,
        storage_path: path,
        uploaded_by: currentUserId,
      });

      if (insertErr) {
        await supabase.storage.from('stickers').remove([path]).catch(() => {});
        setError(formatChatError(insertErr, 'Could not save this sticker.'));
        return;
      }

      setActivePackTab('mine');
      await onStickersUpdated();
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from('stickers').remove([uploadedPath]).catch(() => {});
      }
      setError(formatChatError(err, 'Could not add this sticker.'));
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteCustomSticker(sticker) {
    if (!supabase || !sticker?.id || deletingId) return;
    setDeletingId(sticker.id);
    setError(null);
    try {
      const { error: delErr } = await supabase
        .from('stickers')
        .delete()
        .eq('id', sticker.id);

      if (delErr) {
        setError(formatChatError(delErr, 'Could not delete this sticker.'));
        return;
      }

      if (sticker.storage_path && !sticker.storage_path.startsWith('/')) {
        await supabase.storage
          .from('stickers')
          .remove([sticker.storage_path])
          .catch(() => {});
      }

      await onStickersUpdated();
    } catch (err) {
      setError(formatChatError(err, 'Could not delete this sticker.'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      className="border-t border-[#EADFD2] bg-[#FFFBF5] px-3 sm:px-4 py-3 space-y-2.5 shrink-0"
      aria-label="Sticker picker"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 min-w-0 flex-1">
          {tabs.map((tab) => {
            const active = currentTab?.key === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActivePackTab(tab.key);
                  setManageMode(false);
                  setError(null);
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#E86A33] text-white'
                    : 'bg-white border border-[#D8C7B6] text-[#4A3A2E] hover:bg-[#F7EFE4]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sticker picker"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#D8C7B6] text-[#5C4B3E] hover:bg-[#F7EFE4] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 flex items-start gap-2 text-xs text-[#DC2626]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold break-words">{error.message}</p>
            {error.code ? (
              <p className="text-[10px] opacity-80">Code: {error.code}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {currentTab?.isMine ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              disabled={uploading || myCustomStickers.length >= CHAT_MAX_CUSTOM_STICKERS}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#23543E] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Upload sticker</span>
                </>
              )}
            </button>

            {myCustomStickers.length > 0 ? (
              <button
                type="button"
                onClick={() => setManageMode((v) => !v)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  manageMode
                    ? 'bg-[#DC2626] border-[#DC2626] text-white'
                    : 'bg-white border-[#D8C7B6] text-[#231B15] hover:bg-[#F7EFE4]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{manageMode ? 'Done deleting' : 'Delete a sticker'}</span>
              </button>
            ) : null}
          </div>

          <p className="text-[11px] text-[#7A5438]">
            Auto-resized to 256&times;256 WebP (&le; 100 KB)
          </p>
        </div>
      ) : null}

      {loading && visibleStickers.length === 0 ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#5C4B3E]">
          <Loader2 className="w-4 h-4 animate-spin text-[#E86A33]" aria-hidden="true" />
          <span>Loading stickers...</span>
        </div>
      ) : visibleStickers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D8C7B6] bg-white p-5 text-center space-y-1">
          <p className="text-sm font-bold text-[#231B15]">
            {currentTab?.isMine ? 'No custom stickers yet' : 'No stickers in this pack'}
          </p>
          <p className="text-xs text-[#6A5749]">
            {currentTab?.isMine
              ? 'Tap "Upload sticker" above to add your own transparent PNG or photo (up to 30).'
              : 'Pick another tab to browse KSL stickers.'}
          </p>
        </div>
      ) : (
        <div className="max-h-52 overflow-y-auto grid grid-cols-4 sm:grid-cols-6 gap-2 pr-0.5">
          {visibleStickers.map((sticker) => {
            const url = stickerUrls[sticker.id] || (sticker.storage_path?.startsWith('/') ? sticker.storage_path : '');
            const isDeleting = deletingId === sticker.id;

            return (
              <button
                key={sticker.id}
                type="button"
                disabled={isDeleting || (!manageMode && !url)}
                onClick={() => {
                  if (manageMode && currentTab?.isMine) {
                    handleDeleteCustomSticker(sticker);
                  } else {
                    onSelectSticker(sticker);
                  }
                }}
                aria-label={
                  manageMode && currentTab?.isMine
                    ? `Delete ${sticker.label}`
                    : `Send ${sticker.label} sticker`
                }
                title={
                  manageMode && currentTab?.isMine
                    ? `Tap to delete ${sticker.label}`
                    : sticker.label
                }
                className={`relative min-h-[68px] p-1.5 rounded-2xl border flex items-center justify-center transition-colors cursor-pointer ${
                  manageMode && currentTab?.isMine
                    ? 'bg-[#FEF2F2] border-[#FECACA] hover:bg-[#FEE2E2]'
                    : 'bg-white border-[#EADFD2] hover:bg-[#FFF7EC] hover:border-[#E86A33]/60'
                }`}
              >
                {url ? (
                  <img
                    src={url}
                    alt={sticker.label}
                    loading="lazy"
                    className="w-14 h-14 object-contain pointer-events-none"
                  />
                ) : (
                  <Loader2 className="w-5 h-5 animate-spin text-[#C8B5A2]" aria-hidden="true" />
                )}

                {manageMode && currentTab?.isMine ? (
                  <span
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#DC2626] text-white flex items-center justify-center"
                    aria-hidden="true"
                  >
                    {isDeleting ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <X className="w-3 h-3" />
                    )}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

