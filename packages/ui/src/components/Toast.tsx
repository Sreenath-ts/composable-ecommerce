import { joinClasses } from '../lib/classes';
import { useToastStore, type ToastTone } from '../toast/toast-store';

const toneClasses: Record<ToastTone, string> = {
  info: 'border-brand-600 bg-surface text-ink',
  success: 'border-success-800 bg-success-100 text-success-800',
  error: 'border-danger-800 bg-danger-100 text-danger-800',
};

// Mount once in the shell. Messages are announced politely, so they never interrupt typing.
export function ToastRegion() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={joinClasses(
            'pointer-events-auto flex w-full max-w-sm items-start justify-between gap-3 rounded-card border-l-4 px-4 py-3 text-sm shadow-card',
            toneClasses[toast.tone],
          )}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            className="min-h-11 min-w-11 rounded-control text-sm font-semibold focus-visible:outline-2 focus-visible:outline-focus"
          >
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
