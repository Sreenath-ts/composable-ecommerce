import { useEffect, useState } from 'react';
import type { OrderDto } from '@composable/shared-types';
import { fetchOrder } from './order-api';
import { formatPaise } from '@composable/shared-types';

// The webhook may arrive after the browser callback, so a pending order is re-read a few times.
const POLL_INTERVAL_MS = 2000;
const MAX_POLLS = 10;

interface OrderStatusProps {
  orderId: string;
}

export function OrderStatus({ orderId }: OrderStatusProps) {
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let polls = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    async function read() {
      try {
        const latest = await fetchOrder(orderId);
        if (cancelled) {
          return;
        }
        setOrder(latest);
        polls += 1;
        if (latest.status === 'pending' && polls < MAX_POLLS) {
          timer = setTimeout(() => void read(), POLL_INTERVAL_MS);
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Could not load the order');
        }
      }
    }

    void read();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orderId]);

  if (error !== null) {
    return <p role="alert">{error}</p>;
  }
  if (order === null) {
    return <p>Checking your payment...</p>;
  }
  return (
    <section>
      <p>
        Order {order.orderId}: {statusText(order.status)}
      </p>
      <p>Total {formatPaise(order.amountPaise)}</p>
    </section>
  );
}

function statusText(status: OrderDto['status']): string {
  switch (status) {
    case 'pending':
      return 'waiting for payment confirmation';
    case 'paid':
      return 'paid. Thank you!';
    case 'fulfilled':
      return 'paid and on its way';
    case 'failed':
      return 'payment failed. Nothing was charged.';
    case 'expired':
      return 'expired before payment. Please try again.';
  }
}
