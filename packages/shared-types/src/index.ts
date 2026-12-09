export { PRODUCT_CATEGORIES } from './product.js';
export type {
  ApparelProductDto,
  AttributeValue,
  ElectronicsProductDto,
  GroceryProductDto,
  ProductCategory,
  ProductDto,
  ProductVariantDto,
} from './product.js';
export type { ApiEnvelope, ProductPageDto } from './api.js';
export { EVENT_NAMES, STOCK_CHANGE_REASONS } from './events.js';
export type {
  CartUpdatedEvent,
  EventName,
  OrderCreatedEvent,
  OrderLine,
  OrderPaidEvent,
  PubSubEventMap,
  StockChangedEvent,
  StockChangeReason,
  StreamEventMap,
} from './events.js';
