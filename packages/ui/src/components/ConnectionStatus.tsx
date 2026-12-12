import { joinClasses } from '../lib/classes';

// Mirrors the realtime-client status values; passed in so this package does not depend on the socket.
export type LiveConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

const statusCopy: Record<LiveConnectionStatus, { label: string; dot: string; text: string }> = {
  connecting: { label: 'Connecting', dot: 'bg-warning-800', text: 'text-warning-800' },
  connected: { label: 'Live', dot: 'bg-success-800', text: 'text-success-800' },
  reconnecting: {
    label: 'Reconnecting, stock may be stale',
    dot: 'bg-danger-700',
    text: 'text-danger-800',
  },
};

export function ConnectionStatus({ status }: { status: LiveConnectionStatus }) {
  const copy = statusCopy[status];
  return (
    <p
      role="status"
      className={joinClasses('flex items-center gap-2 text-xs font-medium', copy.text)}
    >
      <span aria-hidden="true" className={joinClasses('size-2 rounded-full', copy.dot)} />
      {copy.label}
    </p>
  );
}
