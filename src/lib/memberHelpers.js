export function getFirstName(name) {
  if (!name || typeof name !== 'string') return '';
  const parts = name.trim().split(/\s+/);
  return parts[0] || '';
}

export function cleanMemberName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // If input is an email address, derive clean capitalized name
  if (trimmed.includes('@')) {
    const userPart = trimmed.split('@')[0];
    const cleaned = userPart.replace(/[0-9._-]+/g, ' ').trim();
    if (cleaned) {
      return cleaned
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
    return userPart;
  }

  return trimmed;
}

export function extractMemberNamesFromSite({
  landingRpcData = [],
  directoryRpcData = [],
  profilesData = [],
  allowedEmailsData = [],
  currentProfile = null,
  fallback = ['Vilas'],
} = {}) {
  const set = new Set();

  function addClean(val) {
    const cleaned = cleanMemberName(val);
    const first = getFirstName(cleaned);
    if (first) set.add(first);
  }

  if (Array.isArray(landingRpcData)) {
    for (const r of landingRpcData) {
      const val = typeof r === 'string' ? r : r?.name || r?.display_name;
      addClean(val);
    }
  }

  if (Array.isArray(directoryRpcData)) {
    for (const m of directoryRpcData) {
      addClean(m?.display_name);
    }
  }

  if (Array.isArray(profilesData)) {
    for (const p of profilesData) {
      addClean(p?.display_name || p?.email);
    }
  }

  if (Array.isArray(allowedEmailsData)) {
    for (const a of allowedEmailsData) {
      addClean(a?.email);
    }
  }

  if (currentProfile?.display_name) {
    addClean(currentProfile.display_name);
  }

  if (set.size > 0) {
    return Array.from(set);
  }

  return Array.isArray(fallback) && fallback.length > 0 ? fallback : ['Vilas'];
}

