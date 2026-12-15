import { apiGet, apiSend } from '../api';

export const PAGE_SIZE = 20;

export interface StockRow {
  sku: string;
  onHand: number;
  reserved: number;
  available: number;
}

export interface StockPage {
  items: StockRow[];
  total: number;
  page: number;
  limit: number;
}

export function fetchStockPage(search: string, page: number) {
  const params = new URLSearchParams({ search, page: String(page), limit: String(PAGE_SIZE) });
  return apiGet<StockPage>(`/api/inventory?${params.toString()}`);
}

export function setOnHand(sku: string, onHand: number) {
  return apiSend<StockRow>(`/api/inventory/${encodeURIComponent(sku)}/on-hand`, 'PUT', { onHand });
}

export function restockSku(sku: string, qty: number) {
  return apiSend<StockRow>(`/api/inventory/${encodeURIComponent(sku)}/restock`, 'POST', { qty });
}
