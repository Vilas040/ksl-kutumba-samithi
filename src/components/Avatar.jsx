import { useState } from 'react';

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
        className={`${sizeClass} ${roundedClass} shrink-0 aspect-square object-cover bg-[#F7EFE4] border border-[#EADFD2]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} shrink-0 aspect-square bg-gradient-to-br from-[#E86A33] to-[#D97706] text-white font-extrabold flex items-center justify-center shadow-xs select-none`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
