export default function Card({
  as: Tag = 'div',
  variant = 'default',
  padding = 'p-4',
  className = '',
  children,
  ...props
}) {
  const variantClasses = {
    default:
      'ksl-blur-plate border border-[var(--ksl-border-strong)]/70',
    elevated:
      'ksl-blur-plate border border-[var(--ksl-border-strong)]/70 shadow-ksl-md',
    subtle:
      'ksl-blur-plate-subtle border border-[var(--ksl-border)]',
    hero:
      'ksl-blur-plate border border-[var(--ksl-border-strong)]/70',
  };

  return (
    <Tag
      className={`rounded-2xl min-w-0 ${variantClasses[variant] || variantClasses.default} ${padding} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}
