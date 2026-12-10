import type { ClientToServerEvents, ServerToClientEvents } from '@composable/shared-types';
import type { Server, Socket } from 'socket.io';

export type UserRole = 'customer' | 'admin';

export interface AuthUser {
  id: string;
  role: UserRole;
}

// Guests have no user. The server decides identity from the JWT, never from client input.
export interface SocketData {
  user: AuthUser | null;
}

type NoServerSideEvents = Record<never, never>;

export type RealtimeSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  NoServerSideEvents,
  SocketData
>;

export type RealtimeServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  NoServerSideEvents,
  SocketData
>;
