import type { PubSub } from '@composable/event-bus';
import { EVENT_NAMES, SOCKET_EVENTS, userRoom } from '@composable/shared-types';
import { cartUpdatedSchema } from '../events/event-schemas.js';
import type { RealtimeServer } from '../types.js';

// Pub/Sub delivers each message to every instance, so each instance emits only to its own
// sockets (io.local). A plain io.to would reach the same browser once per instance.
export function startCartBridge(pubsub: PubSub, io: RealtimeServer): Promise<void> {
  return pubsub.subscribe(EVENT_NAMES.cartUpdated, cartUpdatedSchema, (event) => {
    const { userId, ...update } = event;
    io.local.to(userRoom(userId)).emit(SOCKET_EVENTS.cartUpdated, update);
  });
}
