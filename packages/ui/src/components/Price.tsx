import { formatPaise } from '@composable/shared-types';
import { joinClasses } from '../lib/classes';

export interface PriceProps {
  paise: number;
  className?: string;
}

// Money stays integer paise everywhere; this component is the only place it becomes a rupee string.
export function Price({ paise, className }: PriceProps) {
  return (
    <span className={joinClasses('font-semibold tabular-nums text-ink', className)}>
      {formatPaise(paise)}
    </span>
  );
}
