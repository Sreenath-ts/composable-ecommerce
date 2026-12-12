import type { HTMLAttributes } from 'react';
import { joinClasses } from '../lib/classes';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-canvas text-muted border-line',
  brand: 'bg-brand-50 text-brand-700 border-brand-600',
  success: 'bg-success-100 text-success-800 border-success-800',
  warning: 'bg-warning-100 text-warning-800 border-warning-800',
  danger: 'bg-danger-100 text-danger-800 border-danger-800',
};

export function Badge({ tone = 'neutral', className, ...rest }: BadgeProps) {
  return (
    <span
      className={joinClasses(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        toneClasses[tone],
        className,
      )}
      {...rest}
    />
  );
}
