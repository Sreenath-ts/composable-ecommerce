import { useEffect } from 'react';
import { track } from '@composable/analytics-client';
import { selectLines, useCartStore } from '@composable/cart-store';
import { Card, EmptyState, LoadingRegion, Price, Skeleton, buttonClasses } from '@composable/ui';
import { CheckoutButton } from './CheckoutButton';

export function CheckoutPage() {
  useEffect(() => {
    track({ type: 'checkout_start' });
  }, []);

  const lines = useCartStore(selectLines);
  const signedIn = useCartStore((store) => store.signedIn);
  const subtotalPaise = useCartStore((store) => store.serverCart.subtotalPaise);

  if (signedIn === null) {
    return (
      <LoadingRegion label="Loading checkout">
        <Skeleton className="h-64 w-full" />
      </LoadingRegion>
    );
  }

  if (signedIn === false) {
    return (
      <EmptyState
        title="Sign in to pay"
        description="Your cart is saved, and you can check out once you are signed in."
        action={
          <a href="/login" className={buttonClasses('primary')}>
            Sign in
          </a>
        }
      />
    );
  }

  if (lines.length === 0) {
    return (
      <EmptyState
        title="Nothing to check out"
        description="Add products to your cart first."
        action={
          <a href="/catalog" className={buttonClasses('primary')}>
            Browse the catalog
          </a>
        }
      />
    );
  }

  return (
    <section
      aria-labelledby="checkout-heading"
      className="mx-auto flex w-full max-w-2xl flex-col gap-4"
    >
      <h2 id="checkout-heading" className="text-2xl font-bold text-ink">
        Checkout
      </h2>
      <Card className="flex flex-col gap-3">
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Items</dt>
            <dd className="font-medium">{lines.reduce((total, line) => total + line.qty, 0)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-3">
            <dt className="text-base font-semibold text-ink">Total</dt>
            <dd>
              <Price paise={subtotalPaise} className="text-lg" />
            </dd>
          </div>
        </dl>
        <CheckoutButton />
      </Card>
    </section>
  );
}
