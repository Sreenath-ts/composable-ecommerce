export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

let status: ConnectionStatus = 'connecting';
const listeners = new Set<() => void>();

export function readConnectionStatus(): ConnectionStatus {
  return status;
}

export function subscribeConnectionStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setConnectionStatus(next: ConnectionStatus): void {
  status = next;
  for (const listener of listeners) {
    listener();
  }
}
