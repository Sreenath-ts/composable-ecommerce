import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { RealtimeEnv } from '@composable/config';
import { createPubSub } from '@composable/event-bus';
import { registerHealthCheck } from '@composable/service-runtime';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { startCartBridge } from './bridge/cart.bridge.js';
import { realtimeConsumerSettings } from './bridge/consumer-settings.js';
import { startDashboardEmitter } from './dashboard/dashboard-emitter.js';
import { createOrderWindow } from './dashboard/order-window.js';
import { startOrderPaidBridge } from './bridge/order-paid.bridge.js';
import { startStockBridge } from './bridge/stock.bridge.js';
import { socketAuth } from './socket/auth.js';
import { joinIdentityRooms, registerSocketHandlers } from './socket/handlers.js';
import type { RealtimeServer, RealtimeSocket, SocketData } from './types.js';
import type { ClientToServerEvents, ServerToClientEvents } from '@composable/shared-types';

export interface RealtimeInstance {
  readonly port: number;
  close(): Promise<void>;
}

// One instance is one HTTP server, one Socket.IO server and its bridges. The server itself is
// stateless: everything shared between instances goes through Redis.
export async function startRealtimeInstance(
  config: RealtimeEnv,
  port: number,
): Promise<RealtimeInstance> {
  // Commands and the adapter's publisher share one connection. Each blocking reader needs its own.
  const redis = new Redis(config.REDIS_URL);
  registerHealthCheck('redis', async () => (await redis.ping()) === 'PONG');
  const adapterSubscriber = redis.duplicate();
  const httpServer = createServer(createApp());

  const io: RealtimeServer = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<never, never>,
    SocketData
  >(httpServer, {
    transports: ['websocket'],
    cors: { origin: config.FRONTEND_ORIGIN, credentials: true },
    adapter: createAdapter(redis, adapterSubscriber),
  });

  io.use(socketAuth(config.JWT_SECRET));
  io.on('connection', (socket: RealtimeSocket) => {
    registerSocketHandlers(socket, { inventoryUrl: config.SERVICE_URL_INVENTORY });
    void joinIdentityRooms(socket);
  });

  const pubsub = createPubSub(redis);
  const orderWindow = createOrderWindow(redis);
  const dashboard = startDashboardEmitter(io, orderWindow, {
    intervalMs: config.REALTIME_DASHBOARD_EMIT_MS,
    now: () => Date.now(),
  });
  const stockConsumer = await startStockBridge(
    redis.duplicate(),
    io,
    realtimeConsumerSettings(config, config.STREAM_STOCK),
    config.LOW_STOCK_THRESHOLD,
  );
  const orderConsumer = await startOrderPaidBridge(
    redis.duplicate(),
    orderWindow,
    realtimeConsumerSettings(config, config.STREAM_ORDERS),
  );
  await startCartBridge(pubsub, io);

  await new Promise<void>((resolve) => {
    httpServer.listen(port, resolve);
  });
  const address = httpServer.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Realtime server has no TCP address');
  }

  return {
    port: (address as AddressInfo).port,
    async close() {
      io.close();
      dashboard.stop();
      await stockConsumer.stop();
      await orderConsumer.stop();
      pubsub.close();
      adapterSubscriber.disconnect();
      redis.disconnect();
    },
  };
}
