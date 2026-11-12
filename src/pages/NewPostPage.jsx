import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  ImagePlus,
  Loader2,
  Send,
  Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { compressPostImage } from '../lib/imageCompression';
import { MAX_CAPTION_LENGTH, MAX_POST_IMAGES } from '../lib/postHelpers';

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatKb(bytes) {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function NewPostPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState([]); // [{ id, blob, previewUrl, width, height, sizeBytes, mimeType, extension }]
  const [caption, setCaption] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fileInputRef = useRef(null);
  const itemsRef = useRef([]);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  async function handleFilesSelected(e) {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setError('');
    setNotice('');

    const remainingSlots = MAX_POST_IMAGES - items.length;
    if (remainingSlots <= 0) {
      setError(`You can attach up to ${MAX_POST_IMAGES} photos per post.`);
      return;
    }

    const filesToProcess = fileList.slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      setNotice(
        `Only ${MAX_POST_IMAGES} photos are allowed per post, so the first ${remainingSlots} were selected.`
      );
    }

    setCompressing(true);
    const compressedBatch = [];
    const errors = [];

    for (let i = 0; i < filesToProcess.length; i++) {
      setProgressText(
        `Compressing photo ${i + 1} of ${filesToProcess.length}...`
      );
      try {
        const result = await compressPostImage(filesToProcess[i]);
        compressedBatch.push({
          id: generateUuid(),
          ...result,
        });
      } catch (err) {
        errors.push(
          err?.message || `Could not process "${filesToProcess[i]?.name || 'file'}".`
        );
      }
    }

    setCompressing(false);
    setProgressText('');

    if (compressedBatch.length > 0) {
      setItems((prev) => [...prev, ...compressedBatch].slice(0, MAX_POST_IMAGES));
    }

    if (errors.length > 0) {
      setError(errors[0]);
    }
  }

  function handleRemoveItem(id) {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || compressing) return;

    setError('');
    setNotice('');

    if (items.length === 0) {
      setError('Pick at least 1 photo to share.');
      return;
    }

    if (!supabase || !user?.id) {
      setError('You must be signed in to publish a post.');
      return;
    }

    const cleanCaption = caption.trim();
    if (cleanCaption.length > MAX_CAPTION_LENGTH) {
      setError(`Caption must be ${MAX_CAPTION_LENGTH} characters or less.`);
      return;
    }

    setSubmitting(true);
    const postId = generateUuid();
    const uploadedPaths = [];
    let postInserted = false;

    try {
      // 1. Upload compressed images to private "post-images" bucket under <uid>/<postId>/
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setProgressText(`Uploading photo ${i + 1} of ${items.length}...`);

        const filePath = `${user.id}/${postId}/${i}-${generateUuid()}.${item.extension}`;
        const { error: uploadErr } = await supabase.storage
          .from('post-images')
          .upload(filePath, item.blob, {
            contentType: item.mimeType,
            cacheControl: '3600',
            upsert: false,
          });

        if (uploadErr) {
          throw new Error(uploadErr.message || 'Photo upload failed.');
        }

        uploadedPaths.push(filePath);
      }

      // 2. Insert the post row
      setProgressText('Publishing post...');
      const { error: postErr } = await supabase.from('posts').insert({
        id: postId,
        author_id: user.id,
        caption: cleanCaption || null,
      });

      if (postErr) {
        throw postErr;
      }
      postInserted = true;

      // 3. Insert post_images rows
      const imageRows = items.map((item, idx) => ({
        post_id: postId,
        storage_path: uploadedPaths[idx],
        width: item.width,
        height: item.height,
        position: idx,
      }));

      const { error: imgsErr } = await supabase
        .from('post_images')
        .insert(imageRows);

      if (imgsErr) {
        throw imgsErr;
      }

      navigate('/posts', { replace: true });
    } catch (err) {
      // Clean up any partial uploads or orphaned post row
      if (postInserted) {
        try {
          await supabase.from('posts').delete().eq('id', postId).eq('author_id', user.id);
        } catch {
          // Ignore cleanup errors
        }
      }
      if (uploadedPaths.length > 0) {
        try {
          await supabase.storage.from('post-images').remove(uploadedPaths);
        } catch {
          // Ignore cleanup errors
        }
      }

      const raw = String(err?.message || '').toLowerCase();
      if (raw.includes('daily limit reached') || raw.includes('5 posts per day')) {
        setError('You can share up to 5 posts per day. Come back tomorrow!');
      } else if (raw.includes('row-level security') || raw.includes('permission')) {
        setError('Only approved members and admins can publish posts.');
      } else {
        setError(
          'Could not publish your post right now. Any uploaded files were cleaned up — please try again.'
        );
      }
    } finally {
      setSubmitting(false);
      setProgressText('');
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/posts"
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Back to Posts</span>
        </Link>

        <span className="text-xs font-semibold text-[#7A5438]">
          {items.length} / {MAX_POST_IMAGES} photos
        </span>
      </div>

      <section className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-6 shadow-xs space-y-5">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDE8DC] text-[#C94F1D] text-xs font-bold">
            <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>New Photo Post</span>
          </div>
          <h1 className="text-[clamp(1.4rem,4vw,1.9rem)] font-extrabold text-[#231B15] break-words">
            Share a moment
          </h1>
          <p className="text-sm text-[#5C4B3E] break-words">
            Pick 1–4 photos. We automatically resize and compress them on your
            device so uploads stay fast and lightweight.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* File picker */}
          <div>
            <input
              ref={fileInputRef}
              id="post-images-input"
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesSelected}
              className="sr-only"
            />
            <button
              type="button"
              disabled={compressing || submitting || items.length >= MAX_POST_IMAGES}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl border-2 border-dashed border-[#D8C7B6] hover:border-[#E86A33] bg-[#FFFBF5] hover:bg-[#FFF5EA] disabled:opacity-60 text-[#231B15] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <ImagePlus className="w-5 h-5 text-[#E86A33] shrink-0" aria-hidden="true" />
              <span>
                {items.length >= MAX_POST_IMAGES
                  ? `Maximum ${MAX_POST_IMAGES} photos added`
                  : items.length === 0
                    ? 'Choose 1–4 photos'
                    : 'Add more photos'}
              </span>
            </button>
          </div>

          {/* Previews */}
          {items.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#EADFD2] bg-[#FFFBF5] overflow-hidden flex flex-col min-w-0"
                >
                  <div className="relative bg-[#FAF2E8] aspect-[4/3] overflow-hidden">
                    <img
                      src={item.previewUrl}
                      alt={`Selected photo ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-2 right-2 min-w-[44px] min-h-[44px] rounded-xl bg-black/60 hover:bg-[#DC2626] text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#6A5749]">
                    <span>
                      {item.width}&times;{item.height}
                    </span>
                    <span className="font-semibold text-[#2D6A4F]">
                      {formatKb(item.sizeBytes)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Caption */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="new-post-caption"
                className="block text-sm font-semibold text-[#231B15]"
              >
                Caption (optional)
              </label>
              <span className="text-xs text-[#7A5438]">
                {caption.trim().length} / {MAX_CAPTION_LENGTH}
              </span>
            </div>
            <textarea
              id="new-post-caption"
              rows={3}
              maxLength={MAX_CAPTION_LENGTH}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
              placeholder="Chai and pakoda evening at Kumaraswamy Layout..."
              className="w-full min-h-[96px] p-3.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
          </div>

          {progressText ? (
            <div
              role="status"
              className="rounded-xl bg-[#FFF7EC] border border-[#EADFD2] px-3.5 py-2.5 text-sm font-medium text-[#5C4B3E] flex items-center gap-2.5"
            >
              <Loader2 className="w-4 h-4 animate-spin text-[#E86A33] shrink-0" aria-hidden="true" />
              <span>{progressText}</span>
            </div>
          ) : null}

          {notice ? (
            <p
              role="status"
              className="text-sm font-medium text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-xl px-3.5 py-2.5 break-words"
            >
              {notice}
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="text-sm font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 break-words"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={compressing || submitting || items.length === 0}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>Publishing...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Publish post</span>
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}

