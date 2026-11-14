export function getButtonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
} = {}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-full transition-[background,border-color,box-shadow,transform,opacity] duration-fast ease-standard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)] disabled:opacity-55 disabled:pointer-events-none active:scale-[0.97] cursor-pointer';

  const sizeMap = {
    sm: 'min-h-[44px] px-4 py-2 text-sm',
    md: 'min-h-[44px] px-5 py-2.5 text-sm',
    lg: 'min-h-[48px] px-6 py-2.5 text-base',
    icon: 'min-w-[44px] min-h-[44px] p-2.5',
    thin: 'min-h-[32px] h-[32px] px-2.5 py-1 text-xs font-semibold rounded-xl gap-1.5 shrink-0 whitespace-nowrap',
    iconThin: 'w-[32px] h-[32px] min-w-[32px] min-h-[32px] p-1.5 rounded-xl shrink-0',
  };

  const variantMap = {
    primary:
      'ksl-gradient-fill text-[var(--ksl-on-accent)] border border-transparent',
    teal:
      'ksl-gradient-fill text-[var(--ksl-on-accent)] border border-transparent',
    secondary:
      'bg-[var(--ksl-surface)] hover:bg-[var(--ksl-surface-hover)] active:bg-[var(--ksl-surface-hover)] text-[var(--ksl-text-primary)] border border-[var(--ksl-border-strong)]',
    subtle:
      'bg-[var(--ksl-surface-muted)] hover:bg-[var(--ksl-surface-hover)] active:bg-[var(--ksl-surface-hover)] text-[var(--ksl-text-primary)] border border-[var(--ksl-border)]',
    ghost:
      'bg-transparent hover:bg-[var(--ksl-surface-muted)] active:bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)]',
    danger:
      'bg-transparent hover:bg-[var(--ksl-danger-soft)] active:bg-[var(--ksl-danger-soft)] text-[var(--ksl-danger-text)] border border-[var(--ksl-danger)]',
    dangerSoft:
      'bg-[var(--ksl-danger-soft)] hover:opacity-90 active:opacity-90 text-[var(--ksl-danger-text)] border border-[var(--ksl-danger-border)]',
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

export const THIN_BUTTON_CLASSES = {
  base: 'min-h-[32px] h-[32px] px-2.5 py-1 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap transition-[background,border-color,box-shadow,transform,opacity] duration-fast ease-standard cursor-pointer disabled:opacity-55 disabled:pointer-events-none active:scale-[0.97]',
  icon: 'w-[32px] h-[32px] min-w-[32px] min-h-[32px] p-1.5 rounded-xl inline-flex items-center justify-center shrink-0 transition-[background,border-color,box-shadow,transform,opacity] duration-fast ease-standard cursor-pointer disabled:opacity-55 disabled:pointer-events-none active:scale-[0.97]',
};

export function ThinButton({
  type = 'button',
  variant = 'secondary',
  size = 'thin',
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
