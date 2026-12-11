// A line as the server stores it: identity and quantity only. Prices are looked up at read time.
export interface CartLine {
  sku: string;
  qty: number;
}

export interface CartLineDto extends CartLine {
  name: string;
  unitPricePaise: number;
  linePaise: number;
}

// Money stays in integer paise everywhere, so totals never pick up float rounding.
export interface CartViewDto {
  lines: CartLineDto[];
  itemCount: number;
  subtotalPaise: number;
}

export const CART_MAX_QTY_PER_LINE = 99;
