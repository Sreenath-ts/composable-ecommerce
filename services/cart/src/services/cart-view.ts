import type { CartLine, CartViewDto, VariantPriceDto } from '@composable/shared-types';

// Builds the response shape from stored lines and the prices the catalog returned.
// A SKU missing from prices is dropped: the product was removed after it was added.
export function buildCartView(
  lines: CartLine[],
  prices: Map<string, VariantPriceDto>,
): CartViewDto {
  const viewLines = lines.flatMap((line) => {
    const price = prices.get(line.sku);
    if (price === undefined) {
      return [];
    }
    return [
      {
        sku: line.sku,
        qty: line.qty,
        name: price.name,
        unitPricePaise: price.unitPricePaise,
        linePaise: price.unitPricePaise * line.qty,
      },
    ];
  });

  return {
    lines: viewLines,
    itemCount: viewLines.reduce((sum, line) => sum + line.qty, 0),
    subtotalPaise: viewLines.reduce((sum, line) => sum + line.linePaise, 0),
  };
}
