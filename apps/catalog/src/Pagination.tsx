import { Button } from '@composable/ui';

interface PaginationProps {
  hasPrevious: boolean;
  nextCursor: string | null;
  onPrevious: () => void;
  onNext: (cursor: string) => void;
}

// Cursor-based: the API returns the next cursor only, so "previous" comes from the URL trail.
export function Pagination({ hasPrevious, nextCursor, onPrevious, onNext }: PaginationProps) {
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
      <Button variant="secondary" disabled={!hasPrevious} onClick={onPrevious}>
        Previous
      </Button>
      <Button
        variant="secondary"
        disabled={nextCursor === null}
        onClick={() => nextCursor !== null && onNext(nextCursor)}
      >
        Next
      </Button>
    </nav>
  );
}
