export const CONTROL_INPUT_CLASSES =
  'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--ksl-bg)] border border-[var(--ksl-border-strong)] text-base text-[var(--ksl-text)] placeholder:text-[var(--ksl-text-subtle)] focus:border-[var(--ksl-saffron)] focus:outline-2 focus:outline-[var(--ksl-saffron-glow)] transition-colors';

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
    <div className={`space-y-1.5 min-w-0 ${wrapperClassName}`}>
      {label ? (
        <label
          htmlFor={id}
          className="block text-sm font-semibold text-[var(--ksl-text)]"
        >
          {label}
        </label>
      ) : null}
      <input
        id={id}
        className={`${CONTROL_INPUT_CLASSES} ${
          error ? 'border-[var(--ksl-danger)]' : ''
        } ${className}`}
        {...props}
      />
      {hint && !error ? (
        <p className="text-xs text-[var(--ksl-text-muted)] break-words">{hint}</p>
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
    <div className={`space-y-1.5 min-w-0 ${wrapperClassName}`}>
      {label ? (
        <label
          htmlFor={id}
          className="block text-sm font-semibold text-[var(--ksl-text)]"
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
        <p className="text-xs text-[var(--ksl-text-muted)] break-words">{hint}</p>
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
    <div className={`space-y-1.5 min-w-0 ${wrapperClassName}`}>
      {label ? (
        <label
          htmlFor={id}
          className="block text-sm font-semibold text-[var(--ksl-text)]"
        >
          {label}
        </label>
      ) : null}
      <select
        id={id}
        className={`${CONTROL_INPUT_CLASSES} cursor-pointer ${className}`}
        {...props}
      >
        {children}
      </select>
      {hint ? (
        <p className="text-xs text-[var(--ksl-text-muted)] break-words">{hint}</p>
      ) : null}
    </div>
  );
}
