import { Link } from 'react-router-dom';
import { useCartStore } from '@composable/cart-store';
import type { ProductDto } from '@composable/shared-types';
import { Badge, Button, Card, Price, useToastStore } from '@composable/ui';
import { LiveStock } from './LiveStock';
import { useHoverPrefetch } from './prefetch/use-hover-prefetch';

interface ProductCardProps {
  product: ProductDto;
}

export function ProductCard({ product }: ProductCardProps) {
  const addItem = useCartStore((store) => store.addItem);
  const hoverPrefetch = useHoverPrefetch(product.slug);
  const sku = product.variants[0]?.sku;

  async function handleAdd() {
    if (sku === undefined) {
      return;
    }
    await addItem(sku);
    useToastStore.getState().show(`${product.name} added to cart`, 'success');
  }

  return (
    <div className="h-full" {...hoverPrefetch}>
      <Card className="flex h-full flex-col gap-3">
        <div
          aria-hidden="true"
          className="flex h-28 items-center justify-center rounded-control bg-brand-50 text-sm font-semibold text-brand-700"
        >
          {product.category}
        </div>
        <div className="flex items-start justify-between gap-2">
          <Link
            to={encodeURIComponent(product.slug)}
            className="font-semibold text-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          >
            {product.name}
          </Link>
          <Badge>{product.category}</Badge>
        </div>
        <div className="mt-auto flex flex-col gap-3">
          <Price paise={product.basePricePaise} className="text-lg" />
          {sku !== undefined && <LiveStock sku={sku} />}
          <Button disabled={sku === undefined} onClick={() => void handleAdd()}>
            Add to cart
          </Button>
        </div>
      </Card>
    </div>
  );
}
