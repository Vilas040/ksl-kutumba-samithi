import { supabase } from './supabase';
import { getSafeErrorCode } from './authHelpers';

export const POSTS_PAGE_SIZE = 20;
export const MAX_POST_IMAGES = 4;
export const MAX_CAPTION_LENGTH = 500;
export const MAX_COMMENT_LENGTH = 500;
export const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour

export function formatPostError(
  err,
  fallbackMessage = 'Something went wrong. Please try again.'
) {
  const code = getSafeErrorCode(err, 'POST_ERR');
  const raw = String(err?.message || '').toLowerCase();

  if (code === '42883' || code === 'PGRST202') {
    return {
      message: 'Photo posts setup is incomplete. Please run the latest setup SQL.',
      code,
    };
  }
  if (raw.includes('authentication required')) {
    return {
      message:
        'Your account session could not be verified. Try refreshing or logging in again.',
      code: code === 'POST_ERR' ? 'AUTH_REQ' : code,
    };
  }
  if (code === '42501' || raw.includes('permission denied') || raw.includes('row-level security')) {
    return {
      message: 'You do not have permission to view or update this right now.',
      code: code === 'POST_ERR' ? '42501' : code,
    };
  }
  if (code === 'NETWORK') {
    return {
      message: 'Could not reach the server. Check your internet connection and try again.',
      code,
    };
  }

  return {
    message: fallbackMessage,
    code,
  };
}

export function formatPostTime(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;

    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(date);
  } catch {
    return '';
  }
}

export async function batchSignPostImagesDetailed(posts) {
  if (!supabase || !Array.isArray(posts) || posts.length === 0) {
    return { urls: {}, error: null };
  }

  const pathsSet = new Set();
  for (const post of posts) {
    const imgs = Array.isArray(post?.images) ? post.images : [];
    for (const img of imgs) {
      if (img?.storage_path) {
        pathsSet.add(img.storage_path);
      }
    }
  }

  const paths = [...pathsSet];
  if (paths.length === 0) return { urls: {}, error: null };

  try {
    const { data, error } = await supabase.storage
      .from('post-images')
      .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);

    if (error || !Array.isArray(data)) {
      return {
        urls: {},
        error: formatPostError(
          error,
          'Could not load photos right now. Try refreshing.'
        ),
      };
    }

    const urlMap = {};
    let firstItemError = null;
    for (const item of data) {
      if (item?.path && item?.signedUrl && !item?.error) {
        urlMap[item.path] = item.signedUrl;
      } else if (item?.error && !firstItemError) {
        firstItemError = item.error;
      }
    }

    return {
      urls: urlMap,
      error:
        Object.keys(urlMap).length === 0 && firstItemError
          ? formatPostError(
              { message: String(firstItemError) },
              'Some photos could not be loaded right now.'
            )
          : null,
    };
  } catch (err) {
    return {
      urls: {},
      error: formatPostError(
        err,
        'Could not load photos right now. Check your connection.'
      ),
    };
  }
}

export async function batchSignPostImages(posts) {
  const { urls } = await batchSignPostImagesDetailed(posts);
  return urls;
}

export async function sharePostLink(postId, authorName) {
  const url = `${window.location.origin}/posts/${postId}`;
  const title = authorName
    ? `${authorName} on KSL Kutumba Samithi`
    : 'Photo post on KSL Kutumba Samithi';
  const text = 'Check out this photo post on KSL Kutumba Samithi';

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to clipboard if Web Share failed for another reason
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      // Fallback below
    }
  }

  const ta = document.createElement('textarea');
  ta.value = url;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  return ok ? 'copied' : 'failed';
}

