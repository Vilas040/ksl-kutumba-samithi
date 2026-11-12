export function getButtonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
} = {}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-bold rounded-xl transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-saffron)] disabled:opacity-55 disabled:pointer-events-none active:scale-[0.99] cursor-pointer';

  const sizeMap = {
    sm: 'min-h-[44px] px-3.5 py-2 text-xs sm:text-sm',
    md: 'min-h-[44px] px-4 sm:px-5 py-2.5 text-sm sm:text-base',
    lg: 'min-h-[48px] px-5 sm:px-6 py-3 text-base',
    icon: 'min-w-[44px] min-h-[44px] p-2.5',
  };

  const variantMap = {
    primary:
      'bg-[var(--ksl-saffron)] hover:bg-[var(--ksl-saffron-hover)] text-white shadow-ksl-sm',
    teal:
      'bg-[var(--ksl-teal)] hover:bg-[var(--ksl-teal-hover)] text-white shadow-ksl-sm',
    secondary:
      'bg-[var(--ksl-surface)] hover:bg-[var(--ksl-surface-subtle)] text-[var(--ksl-text)] border border-[var(--ksl-border-strong)] shadow-ksl-sm',
    subtle:
      'bg-[var(--ksl-surface-subtle)] hover:bg-[var(--ksl-surface-hover)] text-[var(--ksl-text)] border border-[var(--ksl-border)]',
    ghost:
      'bg-transparent hover:bg-[var(--ksl-surface-subtle)] text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text)]',
    danger:
      'bg-[var(--ksl-danger)] hover:bg-[var(--ksl-danger-hover)] text-white shadow-ksl-sm',
    dangerSoft:
      'bg-[var(--ksl-danger-soft)] hover:opacity-90 text-[var(--ksl-danger-text)] border border-[var(--ksl-danger-border)]',
  };

  return [
    base,
    sizeMap[size] || sizeMap.md,
    variantMap[variant] || variantMap.primary,
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export default function Button({
  type = 'button',
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      className={getButtonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {children}
    </button>
  );
}
