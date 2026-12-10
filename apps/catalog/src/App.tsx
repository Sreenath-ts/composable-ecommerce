import { LiveStock } from './LiveStock';

// The SKU comes from the URL so the live panel can be checked without a catalog API (arrives later).
export default function CatalogApp() {
  const sku = new URLSearchParams(window.location.search).get('sku');
  return (
    <section>
      <h2>Catalog</h2>
      <p>Placeholder from apps/catalog. Product listing arrives in later phases.</p>
      {sku === null || sku.length === 0 ? (
        <p>Add ?sku=SKU-CODE to the URL to watch live stock.</p>
      ) : (
        <LiveStock sku={sku} />
      )}
    </section>
  );
}
