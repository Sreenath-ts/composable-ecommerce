// Payment states move forward only: pending -> paid -> fulfilled, or pending -> failed or expired.
export const ORDER_STATUSES = ['pending', 'paid', 'fulfilled', 'failed', 'expired'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderLineDto {
  sku: string;
  qty: number;
  unitPricePaise: number;
  linePaise: number;
}

export interface OrderDto {
  orderId: string;
  status: OrderStatus;
  lines: OrderLineDto[];
  amountPaise: number;
  currency: string;
  createdAt: string;
}

// keyId is the public Razorpay key; the secret never leaves the server.
export interface CreateOrderResponse {
  orderId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}

export interface VerifyPaymentBody {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface VerifyPaymentResult {
  orderId: string;
  status: OrderStatus;
}
