import { useState } from 'react';

const FALLBACK_GRADIENTS = [
  'from-[#C24914] to-[#9E370D]',
  'from-[#185E4C] to-[#114638]',
  'from-[#8C4505] to-[#6E3503]',
  'from-[#23488C] to-[#1A376D]',
  'from-[#9A3412] to-[#7C2D12]',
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
  roundedClass = 'rounded-2xl',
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
        className={`${sizeClass} ${roundedClass} shrink-0 aspect-square object-cover bg-[var(--ksl-surface-subtle)] border border-[var(--ksl-border)]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} shrink-0 aspect-square bg-gradient-to-br ${pickGradient(
        name
      )} text-white font-extrabold flex items-center justify-center shadow-ksl-sm ring-1 ring-black/10 select-none`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
