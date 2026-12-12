import type { ReactNode } from 'react';
import { joinClasses } from '../lib/classes';

export interface SkeletonProps {
  className?: string;
}

// Decorative placeholder. Wrap a loading region in LoadingRegion so screen readers hear it once.
export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={joinClasses('animate-pulse rounded-control bg-line', className)}
    />
  );
}

export interface LoadingRegionProps {
  label: string;
  className?: string;
  children: ReactNode;
}

export function LoadingRegion({ label, className, children }: LoadingRegionProps) {
  return (
    <div aria-busy="true" role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
