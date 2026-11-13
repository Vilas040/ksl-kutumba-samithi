export const CONTROL_INPUT_CLASSES =
  'w-full min-h-[52px] px-4 py-3 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-base text-[var(--ksl-text-primary)] placeholder:text-[var(--ksl-text-muted)] focus:border-[var(--ksl-accent)] focus:outline-2 focus:outline-offset-0 focus:outline-[var(--ksl-accent)]/25 transition-colors duration-150';

export function InputField({
  id,
  label,
  hint,
  error,
  className = '',
  wrapperClassName = '',
  ...props
}) {
  return (
    <div className={`space-y-2 min-w-0 ${wrapperClassName}`}>
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-[var(--ksl-text-secondary)]"
        >
          {label}
        </label>
      ) : null}
      <input
        id={id}
        className={`${CONTROL_INPUT_CLASSES} h-[52px] ${
          error ? 'border-[var(--ksl-danger)]' : ''
        } ${className}`}
        {...props}
      />
      {hint && !error ? (
        <p className="text-xs text-[var(--ksl-text-secondary)] break-words">{hint}</p>
      ) : null}
      {error ? (
        <p className="text-xs font-semibold text-[var(--ksl-danger-text)] break-words">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextareaField({
  id,
  label,
  hint,
  error,
  className = '',
  wrapperClassName = '',
  ...props
}) {
  return (
    <div className={`space-y-2 min-w-0 ${wrapperClassName}`}>
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-[var(--ksl-text-secondary)]"
        >
          {label}
        </label>
      ) : null}
      <textarea
        id={id}
        className={`${CONTROL_INPUT_CLASSES} min-h-[96px] resize-y ${
          error ? 'border-[var(--ksl-danger)]' : ''
        } ${className}`}
        {...props}
      />
      {hint && !error ? (
        <p className="text-xs text-[var(--ksl-text-secondary)] break-words">{hint}</p>
      ) : null}
      {error ? (
        <p className="text-xs font-semibold text-[var(--ksl-danger-text)] break-words">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  id,
  label,
  hint,
  className = '',
  wrapperClassName = '',
  children,
  ...props
}) {
  return (
    <div className={`space-y-2 min-w-0 ${wrapperClassName}`}>
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-[var(--ksl-text-secondary)]"
        >
          {label}
        </label>
      ) : null}
      <select
        id={id}
        className={`${CONTROL_INPUT_CLASSES} h-[52px] cursor-pointer ${className}`}
        {...props}
      >
        {children}
      </select>
      {hint ? (
        <p className="text-xs text-[var(--ksl-text-secondary)] break-words">{hint}</p>
      ) : null}
    </div>
  );
}
