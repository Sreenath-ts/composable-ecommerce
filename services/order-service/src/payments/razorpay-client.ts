import Razorpay from 'razorpay';

export interface ProviderPayment {
  id: string;
  status: string;
}

// The only module that talks to Razorpay's API. Everything else depends on this shape, so tests
// replace it without touching the SDK.
export interface PaymentProvider {
  createOrder(input: { amountPaise: number; currency: string; receipt: string }): Promise<string>;
  fetchPayments(razorpayOrderId: string): Promise<ProviderPayment[]>;
}

export function createRazorpayProvider(keyId: string, keySecret: string): PaymentProvider {
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return {
    async createOrder({ amountPaise, currency, receipt }) {
      const order = await client.orders.create({ amount: amountPaise, currency, receipt });
      return order.id;
    },

    async fetchPayments(razorpayOrderId) {
      const response = await client.orders.fetchPayments(razorpayOrderId);
      return response.items.map((payment) => ({ id: payment.id, status: payment.status }));
    },
  };
}
