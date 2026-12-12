import type { SelectHTMLAttributes } from 'react';
import { useId } from 'react';
import { joinClasses } from '../lib/classes';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label: string;
  options: readonly SelectOption[];
  wrapperClassName?: string;
}

// Same label-first contract as Input: every select is announced with its visible label.
export function Select({ label, options, wrapperClassName, id, className, ...rest }: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <div className={joinClasses('flex flex-col gap-1', wrapperClassName)}>
      <label htmlFor={selectId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={selectId}
        className={joinClasses(
          'min-h-11 rounded-control border border-line bg-surface px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus',
          className,
        )}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
