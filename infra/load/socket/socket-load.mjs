// Measures concurrent WebSocket clients and stock-update delivery through the edge.
// Every reservation expects one stock:updated event per client joined to that SKU's room.
// Latency is measured on this machine (send time to receive time), so it includes network and client overhead.
import { readFile } from 'node:fs/promises';
import { io } from 'socket.io-client';

const config = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
const baseUrl = process.env.LOADTEST_BASE_URL ?? config.baseUrl;
const settings = config.socket;
const CONNECT_TIMEOUT_MS = 10_000;
const ROOM_PREFIX = 'product:';

function percentile(sorted, fraction) {
  if (sorted.length === 0) {
    return null;
  }
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

async function adminCookie() {
  const email = process.env.LOADTEST_ADMIN_EMAIL;
  const password = process.env.LOADTEST_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Set LOADTEST_ADMIN_EMAIL and LOADTEST_ADMIN_PASSWORD before running the socket script');
  }
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw new Error(`admin login failed with status ${response.status}`);
  }
  return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

function connectClient(sku, counters) {
  return new Promise((resolve) => {
    const socket = io(baseUrl, { transports: ['websocket'], reconnection: false, timeout: CONNECT_TIMEOUT_MS });
    const timer = setTimeout(() => {
      counters.connectFailures += 1;
      socket.close();
      resolve(null);
    }, CONNECT_TIMEOUT_MS);
    socket.on('connect', () => {
      clearTimeout(timer);
      counters.connected += 1;
      socket.emit('room:join', `${ROOM_PREFIX}${sku}`, (result) => {
        if (!result?.ok) {
          counters.joinFailures += 1;
        }
      });
      resolve(socket);
    });
    socket.on('connect_error', () => {
      clearTimeout(timer);
      counters.connectFailures += 1;
      resolve(null);
    });
  });
}

async function sendRestock(sku, cookie) {
  const response = await fetch(`${baseUrl}/api/inventory/${sku}/restock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ qty: 1 }),
  }).catch(() => null);
  return response?.ok === true;
}

async function main() {
  const cookie = await adminCookie();
  const counters = { connected: 0, connectFailures: 0, joinFailures: 0 };
  const expectedBySku = new Map(settings.skus.map((sku) => [sku, 0]));
  let eventsTimedOut = 0;
  const latencies = [];
  let eventsDelivered = 0;
  let reservationsSent = 0;

  const sockets = [];
  for (let index = 0; index < settings.clients; index += 1) {
    const sku = settings.skus[index % settings.skus.length];
    const socket = await connectClient(sku, counters);
    if (socket) {
      sockets.push({ socket, sku });
      expectedBySku.set(sku, expectedBySku.get(sku) + 1);
    }
  }

  const pendingBySku = new Map(settings.skus.map((sku) => [sku, null]));
  for (const { socket, sku } of sockets) {
    socket.on('stock:updated', (update) => {
      const pending = pendingBySku.get(sku);
      if (update?.sku !== sku || !pending || pending.remaining === 0) {
        return;
      }
      pending.remaining -= 1;
      eventsDelivered += 1;
      latencies.push(Date.now() - pending.sentAt);
    });
  }

  const deadline = Date.now() + settings.durationSeconds * 1000;
  while (Date.now() < deadline) {
    for (const sku of settings.skus) {
      const pending = { sentAt: Date.now(), remaining: expectedBySku.get(sku) };
      pendingBySku.set(sku, pending);
      if (!(await sendRestock(sku, cookie))) {
        pendingBySku.set(sku, null);
        continue;
      }
      reservationsSent += 1;
      await new Promise((resolve) => setTimeout(resolve, settings.deliveryWaitMs));
      eventsTimedOut += pending.remaining;
      pendingBySku.set(sku, null);
    }
  }

  sockets.forEach(({ socket }) => socket.close());
  const sorted = [...latencies].sort((a, b) => a - b);
  const expectedDeliveries = [...expectedBySku.values()].reduce((sum, count) => sum + count, 0) * (reservationsSent / settings.skus.length);
  console.log(JSON.stringify({
    clientsRequested: settings.clients,
    connected: counters.connected,
    connectFailures: counters.connectFailures,
    joinFailures: counters.joinFailures,
    reservationsSent,
    expectedDeliveries,
    eventsDelivered,
    eventsTimedOut,
    deliveryRate: expectedDeliveries === 0 ? null : Number((eventsDelivered / expectedDeliveries).toFixed(4)),
    approxP95Ms: percentile(sorted, 0.95),
    approxP99Ms: percentile(sorted, 0.99),
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'socket load run failed');
  process.exitCode = 1;
});
