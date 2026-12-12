import { selectLines, useCartStore, useLineStock, type CartLine } from '@composable/cart-store';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingRegion,
  Price,
  Skeleton,
  buttonClasses,
} from '@composable/ui';
import { CART_MAX_QTY_PER_LINE } from '@composable/shared-types';

// Shared by the cart page and the header drawer, so both show the same state and controls.
export function CartContents() {
  const lines = useCartStore(selectLines);
  const error = useCartStore((store) => store.error);
  const signedIn = useCartStore((store) => store.signedIn);
  const subtotalPaise = useCartStore((store) => store.serverCart.subtotalPaise);

  if (signedIn === null) {
    return (
      <LoadingRegion label="Loading your cart">
        <Skeleton className="h-24 w-full" />
      </LoadingRegion>
    );
  }

  if (lines.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Add a product from the catalog and it will appear here."
        action={
          <a href="/catalog" className={buttonClasses('primary')}>
            Browse the catalog
          </a>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null && (
        <p role="alert" className="rounded-control bg-danger-100 px-3 py-2 text-sm text-danger-800">
          {error}
        </p>
      )}
      <ul aria-label="Cart lines" className="flex flex-col gap-3">
        {lines.map((line) => (
          <CartLineRow key={line.sku} line={line} />
        ))}
      </ul>
      <Card className="flex flex-col gap-4">
        {signedIn === true ? (
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Subtotal</span>
            <Price paise={subtotalPaise} className="text-lg" />
          </div>
        ) : (
          <p className="text-sm text-muted">
            Sign in to see prices and keep this cart across devices.
          </p>
        )}
        <a href="/checkout" className={buttonClasses('primary', 'w-full')}>
          Checkout
        </a>
      </Card>
    </div>
  );
}

function CartLineRow({ line }: { line: CartLine }) {
  const stock = useLineStock(line.sku);
  const setQty = useCartStore((store) => store.setQty);

  return (
    <li>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <span className="font-semibold text-ink">{line.sku}</span>
          <StockBadge available={stock?.available} />
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            aria-label={`Decrease quantity of ${line.sku}`}
            onClick={() => void setQty(line.sku, line.qty - 1)}
          >
            -
          </Button>
          <span aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums">
            {line.qty}
          </span>
          <Button
            variant="secondary"
            aria-label={`Increase quantity of ${line.sku}`}
            disabled={line.qty >= CART_MAX_QTY_PER_LINE}
            onClick={() => void setQty(line.sku, line.qty + 1)}
          >
            +
          </Button>
        </div>
      </Card>
    </li>
  );
}

function StockBadge({ available }: { available: number | undefined }) {
  if (available === undefined) {
    return <Badge>Checking stock</Badge>;
  }
  if (available === 0) {
    return <Badge tone="danger">Out of stock</Badge>;
  }
  return <Badge tone="success">{available} in stock</Badge>;
}
