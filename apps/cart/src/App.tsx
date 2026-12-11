import { selectLines, useCartStore, useLineStock, type CartLine } from '@composable/cart-store';
import { CART_MAX_QTY_PER_LINE, formatPaise } from '@composable/shared-types';

export default function CartApp() {
  const lines = useCartStore(selectLines);
  const error = useCartStore((store) => store.error);
  const signedIn = useCartStore((store) => store.signedIn);
  const subtotalPaise = useCartStore((store) => store.serverCart.subtotalPaise);

  if (lines.length === 0) {
    return (
      <section>
        <h2>Cart</h2>
        <p>Your cart is empty.</p>
      </section>
    );
  }

  return (
    <section>
      <h2>Cart</h2>
      {error !== null && <p role="alert">{error}</p>}
      <ul>
        {lines.map((line) => (
          <CartLineRow key={line.sku} line={line} />
        ))}
      </ul>
      {signedIn === true ? (
        <p>Subtotal {formatPaise(subtotalPaise)}</p>
      ) : (
        <p>Sign in to see prices and keep this cart across devices.</p>
      )}
      {lines.length > 0 && <a href="/checkout">Checkout</a>}
    </section>
  );
}

function CartLineRow({ line }: { line: CartLine }) {
  const stock = useLineStock(line.sku);
  const setQty = useCartStore((store) => store.setQty);
  const outOfStock = stock?.available === 0;

  return (
    <li>
      <span>{line.sku}</span> <span>qty {line.qty}</span>{' '}
      <button type="button" onClick={() => void setQty(line.sku, line.qty - 1)}>
        -
      </button>
      <button
        type="button"
        disabled={line.qty >= CART_MAX_QTY_PER_LINE}
        onClick={() => void setQty(line.sku, line.qty + 1)}
      >
        +
      </button>{' '}
      {outOfStock ? (
        <strong>Out of stock</strong>
      ) : (
        stock !== undefined && <span>{stock.available} in stock</span>
      )}
    </li>
  );
}
