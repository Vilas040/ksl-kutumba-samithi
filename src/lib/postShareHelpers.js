export const MAX_SHARE_TARGETS = 10;
export const MAX_SHARE_NOTE_LENGTH = 140;
export const MAX_SHARES_PER_HOUR = 30;

/**
 * Validates post share parameters before sending to the RPC.
 */
export function validatePostShareParams({
  callerRole,
  isCallerBlocked,
  post,
  targets,
  note,
  recentHourlySharesCount = 0,
}) {
  if (!callerRole || !['member', 'admin'].includes(callerRole)) {
    return { valid: false, error: 'Only active members and admins can share posts.' };
  }

  if (isCallerBlocked) {
    return { valid: false, error: 'Access denied: blocked account.' };
  }

  if (!post || !post.id || post.is_author_blocked) {
    return { valid: false, error: 'Post not found or not accessible.' };
  }

  const cleanNote = typeof note === 'string' ? note.trim() : '';
  if (cleanNote.length > MAX_SHARE_NOTE_LENGTH) {
    return {
      valid: false,
      error: `Note must be at most ${MAX_SHARE_NOTE_LENGTH} characters.`,
    };
  }

  if (!Array.isArray(targets) || targets.length === 0) {
    return { valid: false, error: 'Please select at least 1 chat to share with.' };
  }

  if (targets.length > MAX_SHARE_TARGETS) {
    return {
      valid: false,
      error: `You can select at most ${MAX_SHARE_TARGETS} chats at a time.`,
    };
  }

  if (recentHourlySharesCount >= MAX_SHARES_PER_HOUR) {
    return {
      valid: false,
      error: `Rate limit reached: at most ${MAX_SHARES_PER_HOUR} shares per hour.`,
    };
  }

  return { valid: true, note: cleanNote || null };
}

/**
 * Validates individual share targets.
 */
export function validateShareTarget({
  target,
  callerUserId,
  callerGroupIds = new Set(),
}) {
  if (!target || !target.id || !target.type) {
    return { success: false, error: 'Invalid target structure.' };
  }

  if (target.type === 'group') {
    if (!callerGroupIds.has(target.id)) {
      return { success: false, error: 'You are not a member of this group' };
    }
    return { success: true };
  }

  if (target.type === 'member') {
    if (target.id === callerUserId) {
      return { success: false, error: 'Cannot share with yourself' };
    }
    if (target.is_blocked) {
      return { success: false, error: 'Member is blocked' };
    }
    if (!['member', 'admin'].includes(target.role)) {
      return { success: false, error: 'Member is not active' };
    }
    return { success: true };
  }

  return { success: false, error: 'Unknown target type' };
}

