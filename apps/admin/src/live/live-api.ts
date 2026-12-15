import { apiGet } from '../api';

export interface SalesSummary {
  ordersLastMinute: number;
  ordersLastHour: number;
  asOf: string;
}

// grid[day][hour]: day 0 is Sunday. Hours and weekdays are UTC.
export interface SalesHeatmap {
  from: string;
  to: string;
  timezone: string;
  grid: number[][];
  totalOrders: number;
}

export function fetchSummary() {
  return apiGet<SalesSummary>('/api/admin/sales/summary');
}

export function fetchHeatmap() {
  return apiGet<SalesHeatmap>('/api/admin/sales/heatmap');
}
