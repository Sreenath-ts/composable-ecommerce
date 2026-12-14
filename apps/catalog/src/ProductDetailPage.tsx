import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { track } from '@composable/analytics-client';
import { useCartStore } from '@composable/cart-store';
import type { ProductDto, ProductVariantDto } from '@composable/shared-types';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingRegion,
  Price,
  Skeleton,
  joinClasses,
  useToastStore,
} from '@composable/ui';
import { LiveStock } from './LiveStock';
import { usePrefetchScheduler } from './prefetch/PrefetchProvider';
import { useProductViewTracking } from './prefetch/use-product-view-tracking';
import { productQueryOptions } from './product-query';
import { getProduct } from './catalog-api';

export function ProductDetailPage() {
  const { slug = '' } = useParams();
  // Keyed by slug so a move to another product starts with fresh view and prefetch state.
  return <ProductContent key={slug} slug={slug} />;
}

function ProductContent({ slug }: { slug: string }) {
  const query = useQuery(productQueryOptions(slug, getProduct));
  const scheduler = usePrefetchScheduler();
  useProductViewTracking(slug, query.data);

  useEffect(() => {
    void scheduler.predictFor(slug);
  }, [scheduler, slug]);

  return (
    <section className="flex flex-col gap-6">
      <Link to=".." className="w-fit text-sm font-medium text-brand-700 underline">
        Back to catalog
      </Link>
      {query.isPending && (
        <LoadingRegion label="Loading product">
          <Skeleton className="h-72 w-full" />
        </LoadingRegion>
      )}
      {query.isError && (
        <ProductError
          message={query.error instanceof Error ? query.error.message : 'Could not load this data'}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.data !== undefined && <ProductView product={query.data} />}
    </section>
  );
}

function ProductError({ message, onRetry }: { message: string; onRetry: () => void }) {
  if (message === 'Product not found') {
    return <EmptyState title="Product not found" description="It may have been removed." />;
  }
  return <ErrorState message={message} onRetry={onRetry} />;
}

function ProductView({ product }: { product: ProductDto }) {
  const addItem = useCartStore((store) => store.addItem);
  const variant = product.variants[0];
  // Variants are picked by SKU, so the stock badge and the cart line always refer to the same item.
  const [selectedSku, setSelectedSku] = useState(variant?.sku ?? '');

  if (variant === undefined) {
    return (
      <EmptyState title="Not available" description="This product has no variants to buy yet." />
    );
  }

  const selected = product.variants.find((item) => item.sku === selectedSku) ?? variant;
  const unitPrice = selected.priceOverridePaise ?? product.basePricePaise;

  async function handleAdd() {
    await addItem(selected.sku);
    track({ type: 'add_to_cart', sku: selected.sku, qty: 1 });
    useToastStore.getState().show(`${product.name} added to cart`, 'success');
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">{product.category}</Badge>
        </div>
        <h2 className="text-3xl font-bold text-ink">{product.name}</h2>
        <p className="max-w-prose text-base text-muted">{product.description}</p>
        <AttributeList attributes={product.attributes} />
      </Card>
      <Card className="flex flex-col gap-5">
        <Price paise={unitPrice} className="text-2xl" />
        <VariantPicker
          variants={product.variants}
          selectedSku={selected.sku}
          onSelect={setSelectedSku}
        />
        <LiveStock sku={selected.sku} />
        <Button onClick={() => void handleAdd()}>Add to cart</Button>
      </Card>
    </div>
  );
}

function AttributeList({ attributes }: { attributes: ProductDto['attributes'] }) {
  const entries = Object.entries(attributes);
  if (entries.length === 0) {
    return null;
  }
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
      {entries.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="font-medium text-muted">{name}</dt>
          <dd className="text-ink">
            {typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface VariantPickerProps {
  variants: ProductVariantDto[];
  selectedSku: string;
  onSelect: (sku: string) => void;
}

function VariantPicker({ variants, selectedSku, onSelect }: VariantPickerProps) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium text-ink">Choose an option</legend>
      <div className="flex flex-wrap gap-2">
        {variants.map((variant) => {
          const isSelected = variant.sku === selectedSku;
          return (
            <button
              key={variant.sku}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(variant.sku)}
              className={joinClasses(
                'min-h-11 min-w-11 rounded-control border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                isSelected
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-line bg-surface text-ink hover:bg-canvas',
              )}
            >
              {Object.values(variant.optionValues).join(' / ')}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
