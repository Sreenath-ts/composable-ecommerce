import { EVENT_NAMES } from '@composable/shared-types';
import { emit } from '@composable/event-bus';
import type { Redis } from 'ioredis';
import type { StockPublisher } from '../services/stock.service.js';

export interface StockPublisherOptions {
  stream: string;
  maxLen: number;
}

export function createStockPublisher(redis: Redis, options: StockPublisherOptions): StockPublisher {
  return {
    async publishStockChanged(event) {
      await emit(redis, options.stream, EVENT_NAMES.stockChanged, event, {
        maxLen: options.maxLen,
      });
    },
  };
}
