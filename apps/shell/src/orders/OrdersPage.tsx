import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useCartStore } from '@composable/cart-store';
import type { OrderDto, OrderStatus } from '@composable/shared-types';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingRegion,
  Price,
  Skeleton,
  buttonClasses,
} from '@composable/ui';
import { fetchOrders } from './orders-api';

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  fulfilled: 'Fulfilled',
  failed: 'Payment failed',
  expired: 'Expired',
};

const STATUS_TONE: Record<OrderStatus, Tone> = {
  pending: 'warning',
  paid: 'success',
  fulfilled: 'brand',
  failed: 'danger',
  expired: 'neutral',
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; orders: OrderDto[] };

export function OrdersPage() {
  const signedIn = useCartStore((store) => store.signedIn);
  const { state, retry } = useOrders(signedIn === true);

  if (signedIn === false) {
    return <Navigate to="/login" replace />;
  }

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-ink">Your orders</h1>
      <OrdersContent state={state} onRetry={retry} />
    </section>
  );
}

function OrdersContent({ state, onRetry }: { state: LoadState; onRetry: () => void }) {
  if (state.status === 'loading') {
    return (
      <LoadingRegion label="Loading your orders">
        <Skeleton className="h-24 w-full" />
      </LoadingRegion>
    );
  }
  if (state.status === 'error') {
    return <ErrorState message={state.message} onRetry={onRetry} />;
  }
  if (state.orders.length === 0) {
    return (
      <EmptyState
        title="No orders yet"
        description="Orders you place appear here with their status."
        action={
          <Link to="/catalog" className={buttonClasses('primary')}>
            Browse the catalog
          </Link>
        }
      />
    );
  }
  return (
    <ul aria-label="Orders" className="flex flex-col gap-3">
      {state.orders.map((order) => (
        <li key={order.orderId}>
          <OrderRow order={order} />
        </li>
      ))}
    </ul>
  );
}

function OrderRow({ order }: { order: OrderDto }) {
  const itemCount = order.lines.reduce((total, line) => total + line.qty, 0);
  const placedOn = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <Link
          to={`/checkout/orders/${encodeURIComponent(order.orderId)}`}
          className="font-semibold text-brand-700 underline"
        >
          Order {order.orderId.slice(0, 8)}
        </Link>
        <span className="text-sm text-muted">
          {placedOn} · {itemCount} {itemCount === 1 ? 'item' : 'items'}
        </span>
      </div>
      <div className="flex items-center gap-4">
        <Badge tone={STATUS_TONE[order.status]}>{STATUS_LABEL[order.status]}</Badge>
        <Price paise={order.amountPaise} />
      </div>
    </Card>
  );
}

function useOrders(enabled: boolean) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let active = true;
    setState({ status: 'loading' });
    fetchOrders().then(
      (orders) => {
        if (active) {
          setState({ status: 'ready', orders });
        }
      },
      (error: unknown) => {
        if (active) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : 'Could not load your orders',
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, attempt]);

  return { state, retry: () => setAttempt((count) => count + 1) };
}
