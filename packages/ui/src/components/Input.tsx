import { useId, type InputHTMLAttributes } from 'react';
import { joinClasses } from '../lib/classes';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  // Required: every input needs a visible label for screen readers and for tap targets.
  label: string;
  error?: string;
  hint?: string;
  // Used by the header search, where the label is announced but not drawn.
  hideLabel?: boolean;
  wrapperClassName?: string;
}

export function Input({
  label,
  error,
  hint,
  hideLabel,
  wrapperClassName,
  id,
  className,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = [error ? `${inputId}-error` : null, hint ? `${inputId}-hint` : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={joinClasses('flex flex-col gap-1', wrapperClassName)}>
      <label htmlFor={inputId} className={hideLabel ? 'sr-only' : 'text-sm font-medium text-ink'}>
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={joinClasses(
          'min-h-11 w-full min-w-0 rounded-control border bg-surface px-3 text-base text-ink placeholder:text-subtle focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus',
          error ? 'border-danger-700' : 'border-line',
          className,
        )}
        {...rest}
      />
      {hint && !error && (
        <p id={`${inputId}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} className="text-xs font-medium text-danger-800">
          {error}
        </p>
      )}
    </div>
  );
}
