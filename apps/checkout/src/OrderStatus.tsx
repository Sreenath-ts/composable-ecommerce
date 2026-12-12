import { useEffect, useState } from 'react';
import type { OrderDto } from '@composable/shared-types';
import { Card, Price, Skeleton, LoadingRegion, buttonClasses } from '@composable/ui';
import { fetchOrder } from './order-api';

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
    return (
      <p role="alert" className="rounded-control bg-danger-100 px-3 py-2 text-sm text-danger-800">
        {error}
      </p>
    );
  }
  if (order === null || order.status === 'pending') {
    return (
      <LoadingRegion label="Checking your payment">
        <Skeleton className="h-24 w-full" />
        <p className="mt-3 text-sm text-muted">Checking your payment...</p>
      </LoadingRegion>
    );
  }

  const succeeded = order.status === 'paid' || order.status === 'fulfilled';
  return (
    <Card className="flex flex-col gap-4">
      <h2
        className={
          succeeded ? 'text-xl font-bold text-success-800' : 'text-xl font-bold text-danger-800'
        }
      >
        {succeeded ? 'Payment received' : 'Payment not completed'}
      </h2>
      <p className="text-sm text-muted">{statusText(order.status)}</p>
      <dl className="flex items-center justify-between text-sm">
        <dt className="text-muted">Order</dt>
        <dd className="font-mono text-xs text-ink">{order.orderId}</dd>
      </dl>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted">Total</span>
        <Price paise={order.amountPaise} className="text-lg" />
      </div>
      {!succeeded && (
        <a href="/checkout" className={buttonClasses('primary')}>
          Try again
        </a>
      )}
    </Card>
  );
}

function statusText(status: OrderDto['status']): string {
  switch (status) {
    case 'pending':
      return 'Waiting for payment confirmation.';
    case 'paid':
      return 'Thank you. Your order is confirmed.';
    case 'fulfilled':
      return 'Your order is paid and on its way.';
    case 'failed':
      return 'The payment failed. Nothing was charged.';
    case 'expired':
      return 'The order expired before payment. Please try again.';
  }
}
