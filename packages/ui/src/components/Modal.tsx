import { useEffect, useRef, type ReactNode } from 'react';
import { joinClasses } from '../lib/classes';

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  // 'side' renders a drawer pinned to the right edge; 'center' renders a dialog.
  placement?: 'center' | 'side';
}

// The native <dialog> gives focus trapping, Escape to close and focus return for free.
export function Modal({ open, title, onClose, children, placement = 'center' }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onClose={onClose}
      className={joinClasses(
        'bg-surface p-0 text-ink backdrop:bg-ink/50',
        placement === 'side'
          ? 'm-0 ml-auto h-dvh max-h-none w-full max-w-md rounded-none'
          : 'm-auto w-[min(92vw,32rem)] rounded-card shadow-card',
      )}
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 min-w-11 rounded-control px-3 text-sm font-semibold hover:bg-canvas focus-visible:outline-2 focus-visible:outline-focus"
        >
          Close
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
