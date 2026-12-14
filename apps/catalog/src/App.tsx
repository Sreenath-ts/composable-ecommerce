import './app.css';
import { Route, Routes } from 'react-router-dom';
import { CatalogPage } from './CatalogPage';
import { ProductDetailPage } from './ProductDetailPage';
import { CatalogProviders } from './prefetch/PrefetchProvider';
import { PrefetchPageBudget } from './prefetch/PrefetchPageBudget';

// Works inside the shell's router (mounted at /catalog/*) and inside its own BrowserRouter standalone.
export default function CatalogApp() {
  return (
    <CatalogProviders>
      <PrefetchPageBudget />
      <Routes>
        <Route index element={<CatalogPage />} />
        <Route path=":slug" element={<ProductDetailPage />} />
      </Routes>
    </CatalogProviders>
  );
}
