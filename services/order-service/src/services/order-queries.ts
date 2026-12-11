import type { OrderDto } from '@composable/shared-types';
import type { OrderRecord } from '../models/order.model.js';

export function toOrderDto(record: OrderRecord): OrderDto {
  return {
    orderId: record.orderId,
    status: record.status,
    lines: record.lines.map((line) => ({
      sku: line.sku,
      qty: line.qty,
      unitPricePaise: line.unitPricePaise,
      linePaise: line.linePaise,
    })),
    amountPaise: record.amountPaise,
    currency: record.currency,
    createdAt: (record.createdAt ?? new Date(0)).toISOString(),
  };
}
