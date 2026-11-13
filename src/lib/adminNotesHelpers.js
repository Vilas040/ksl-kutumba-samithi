export function validateAdminNoteInput({ title = '', body = '', audience = 'members', expiry = 'never' } = {}) {
  const trimmedBody = (body || '').trim();
  const trimmedTitle = (title || '').trim();

  if (!trimmedBody) {
    return { valid: false, error: 'Note message cannot be empty.' };
  }

  if (trimmedBody.length > 600) {
    return { valid: false, error: 'Note message cannot exceed 600 characters.' };
  }

  if (trimmedTitle.length > 60) {
    return { valid: false, error: 'Title cannot exceed 60 characters.' };
  }

  if (audience !== 'members' && audience !== 'everyone') {
    return { valid: false, error: 'Audience must be "members" or "everyone".' };
  }

  if (expiry !== 'never' && expiry !== '24' && expiry !== '168' && expiry !== null && expiry !== 24 && expiry !== 168) {
    return { valid: false, error: 'Invalid expiry duration.' };
  }

  return { valid: true };
}

export function formatAdminNoteDisplayTitle(note) {
  if (!note) return '';
  if (note.title && note.title.trim()) return note.title.trim();
  const body = (note.body || '').trim();
  const firstLine = body.split('\n')[0].trim();
  if (firstLine.length > 50) {
    return `${firstLine.slice(0, 50)}...`;
  }
  return firstLine || 'Admin Note';
}

export function getAdminNoteStatusBadge(status) {
  switch (status) {
    case 'active':
      return { label: 'Active', variant: 'info' };
    case 'expired':
      return { label: 'Expired', variant: 'warn' };
    case 'retired':
      return { label: 'Retired', variant: 'neutral' };
    default:
      return { label: status || 'Unknown', variant: 'neutral' };
  }
}

export function getAudienceBadge(audience) {
  if (audience === 'everyone') {
    return { label: 'Everyone', variant: 'teal' };
  }
  return { label: 'Members only', variant: 'saffron' };
}

export function countUnreadAdminNotes(notes) {
  if (!Array.isArray(notes)) return 0;
  return notes.filter((n) => !n.read_at).length;
}

export function getUnseenAdminNotes(notes) {
  if (!Array.isArray(notes)) return [];
  return notes.filter((n) => !n.seen_at);
}

