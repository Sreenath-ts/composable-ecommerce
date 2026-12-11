import { describe, expect, it } from 'vitest';
import { OrderError } from './order-errors.js';
import { createOrder } from './create-order.js';
import { buildDeps } from '../test/fakes.js';

const HEADERS = { 'x-user-id': 'user-1', 'x-user-signature': 'sig' };

describe('createOrder', () => {
  it('prices the cart from catalog, reserves each line, and stores a pending order', async () => {
    const { deps, memory, created, reserved, published } = buildDeps({
      cartLines: [
        { sku: 'TEE', qty: 2 },
        { sku: 'CAP', qty: 1 },
      ],
      prices: { TEE: 49900, CAP: 39900 },
    });

    const result = await createOrder(deps, 'user-1', HEADERS);

    expect(result.amountPaise).toBe(2 * 49900 + 39900);
    expect(result.keyId).toBe('rzp_test_fake_key_id');
    expect(created).toEqual([{ amountPaise: 139700, receipt: 'ord_1' }]);
    expect(reserved).toEqual([
      { sku: 'TEE', qty: 2 },
      { sku: 'CAP', qty: 1 },
    ]);
    expect(memory.orders.get('ord_1')?.status).toBe('pending');
    expect(published.map((event) => event.name)).toEqual(['order.created']);
  });

  it('refuses an empty cart before touching stock or the payment provider', async () => {
    const { deps, created, reserved } = buildDeps({ cartLines: [] });

    await expect(createOrder(deps, 'user-1', HEADERS)).rejects.toMatchObject({ status: 400 });
    expect(reserved).toEqual([]);
    expect(created).toEqual([]);
  });

  it('refuses a SKU the catalog no longer knows, instead of charging an unknown price', async () => {
    const { deps, created } = buildDeps({
      cartLines: [{ sku: 'GONE', qty: 1 }],
      prices: {},
    });

    await expect(createOrder(deps, 'user-1', HEADERS)).rejects.toMatchObject({ status: 409 });
    expect(created).toEqual([]);
  });

  it('releases the lines already reserved when a later line has no stock', async () => {
    const { deps, released, created, memory } = buildDeps({
      cartLines: [
        { sku: 'TEE', qty: 1 },
        { sku: 'CAP', qty: 3 },
      ],
      prices: { TEE: 100, CAP: 100 },
      stock: { CAP: 'insufficient' },
    });

    await expect(createOrder(deps, 'user-1', HEADERS)).rejects.toMatchObject({ status: 409 });
    expect(released).toEqual([{ sku: 'TEE', qty: 1 }]);
    expect(created).toEqual([]);
    expect(memory.orders.size).toBe(0);
  });

  it('releases every reservation and reports 502 when the payment provider fails', async () => {
    const { deps, released } = buildDeps({
      cartLines: [{ sku: 'TEE', qty: 1 }],
      prices: { TEE: 100 },
      providerOptions: { failCreate: true },
    });

    const failure = createOrder(deps, 'user-1', HEADERS);
    await expect(failure).rejects.toBeInstanceOf(OrderError);
    await expect(failure).rejects.toMatchObject({ status: 502 });
    expect(released).toEqual([{ sku: 'TEE', qty: 1 }]);
  });

  it('reports an expired cart session as 401', async () => {
    const { deps } = buildDeps({ prices: {} });
    deps.readCart = async () => ({ kind: 'unauthorized' });

    await expect(createOrder(deps, 'user-1', HEADERS)).rejects.toMatchObject({ status: 401 });
  });
});
