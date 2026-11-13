import { useState } from 'react';

const FALLBACK_GRADIENTS = [
  'bg-[var(--ksl-accent-soft)]',
  'bg-[var(--ksl-accent-soft)]',
  'bg-[var(--ksl-accent-soft)]',
  'bg-[var(--ksl-accent-soft)]',
  'bg-[var(--ksl-accent-soft)]',
];

function pickGradient(name) {
  const s = (name || 'K').trim();
  let sum = 0;
  for (let i = 0; i < s.length; i++) {
    sum = (sum + s.charCodeAt(i)) % FALLBACK_GRADIENTS.length;
  }
  return FALLBACK_GRADIENTS[sum];
}

export default function Avatar({
  src,
  name,
  sizeClass = 'w-14 h-14 text-xl',
  roundedClass = 'rounded-full',
}) {
  const [imgError, setImgError] = useState(false);
  const initial = (name || 'K').trim().charAt(0).toUpperCase() || 'K';

  if (src && !imgError) {
    return (
      <img
        key={src}
        src={src}
        alt={name ? `${name}'s avatar` : 'User avatar'}
        loading="lazy"
        onError={() => setImgError(true)}
        className={`${sizeClass} ${roundedClass} shrink-0 aspect-square object-cover bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} shrink-0 aspect-square ${pickGradient(
        name
      )} text-[var(--ksl-accent-text)] font-semibold flex items-center justify-center border border-[var(--ksl-border)] select-none`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
