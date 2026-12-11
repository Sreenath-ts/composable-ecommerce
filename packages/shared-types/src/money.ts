const RUPEE_FORMAT = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

// Prices are integer paise, so the division happens once, at the display edge.
export function formatPaise(paise: number): string {
  return RUPEE_FORMAT.format(paise / 100);
}
