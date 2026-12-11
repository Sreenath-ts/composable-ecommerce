import { useEffect, useState } from 'react';
import { useCartStore } from '@composable/cart-store';
import {
  formatPaise,
  type ApiEnvelope,
  type ProductDto,
  type ProductPageDto,
} from '@composable/shared-types';
import { LiveStock } from './LiveStock';

type LoadState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; products: ProductDto[] };

const PAGE_SIZE = 20;

export function ProductList() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const addItem = useCartStore((store) => store.addItem);

  useEffect(() => {
    void loadProducts().then(setState);
  }, []);

  if (state.status === 'loading') {
    return <p>Loading products...</p>;
  }
  if (state.status === 'failed') {
    return <p role="alert">{state.message}</p>;
  }

  return (
    <ul>
      {state.products.map((product) => {
        const sku = product.variants[0]?.sku;
        if (sku === undefined) {
          return null;
        }
        return (
          <li key={product.id}>
            <strong>{product.name}</strong> {formatPaise(product.basePricePaise)}
            <LiveStock sku={sku} />
            <button type="button" onClick={() => void addItem(sku)}>
              Add to cart
            </button>
          </li>
        );
      })}
    </ul>
  );
}

async function loadProducts(): Promise<LoadState> {
  try {
    const response = await fetch(`/api/catalog/products?limit=${PAGE_SIZE}`, {
      credentials: 'include',
    });
    const body = (await response.json()) as ApiEnvelope<ProductPageDto>;
    if (!response.ok || body.data === null) {
      return { status: 'failed', message: body.error ?? 'Could not load products' };
    }
    return { status: 'ready', products: body.data.items };
  } catch {
    return { status: 'failed', message: 'Could not load products' };
  }
}
