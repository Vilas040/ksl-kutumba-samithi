export function needsCircleChoice({
  session,
  profile,
  role,
  isBlocked = false,
  circles = [],
  circlesLoaded = true,
} = {}) {
  if (!session || !profile) return false;
  if (isBlocked || profile.is_blocked) return false;
  if (role !== 'member') return false;
  if (!circlesLoaded) return false;
  return !Array.isArray(circles) || circles.length === 0;
}

export function formatFriendOfLine(circles) {
  if (!Array.isArray(circles) || circles.length === 0) return '';
  const labels = circles
    .map((c) => (typeof c?.label === 'string' ? c.label.trim() : ''))
    .filter(Boolean);
  if (labels.length === 0) return '';
  if (labels.length === 1) return `Friend of ${labels[0]}`;
  if (labels.length === 2) return `Friend of ${labels[0]} & ${labels[1]}`;
  return `Friend of ${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}`;
}

