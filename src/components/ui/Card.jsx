export default function Card({
  as: Tag = 'div',
  variant = 'default',
  padding = 'p-5 sm:p-6',
  className = '',
  children,
  ...props
}) {
  const variantClasses = {
    default:
      'bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-sm',
    elevated:
      'bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-md',
    subtle:
      'bg-[var(--ksl-surface-subtle)] border border-[var(--ksl-border)]',
    hero:
      'ksl-hero-surface border border-[var(--ksl-border)] shadow-ksl-md',
  };

  return (
    <Tag
      className={`rounded-3xl min-w-0 ${variantClasses[variant] || variantClasses.default} ${padding} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}
