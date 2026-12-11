import { useState } from 'react';
import { createOrder, verifyPayment } from './order-api';
import { loadRazorpayCheckout, openRazorpay, type RazorpaySuccess } from './razorpay-script';
import { OrderStatus } from './OrderStatus';

const CHECKOUT_NAME = 'Composable Commerce';

type Phase = 'idle' | 'starting' | 'paying' | 'confirming' | 'done' | 'error';

export function CheckoutButton() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [orderId, setOrderId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function start() {
    setPhase('starting');
    setMessage(null);
    try {
      const order = await createOrder();
      await loadRazorpayCheckout();
      setOrderId(order.orderId);
      setPhase('paying');
      openRazorpay({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: CHECKOUT_NAME,
        handler: (response) => void confirm(response),
        modal: { ondismiss: () => setPhase('idle') },
      });
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Checkout could not start');
      setPhase('error');
    }
  }

  // The browser's success is only a claim; the server checks the signature before we show success.
  async function confirm(response: RazorpaySuccess) {
    setPhase('confirming');
    try {
      await verifyPayment(response);
      setPhase('done');
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Payment could not be confirmed');
      setPhase('error');
    }
  }

  return (
    <section>
      <button
        type="button"
        onClick={() => void start()}
        disabled={phase === 'starting' || phase === 'paying' || phase === 'confirming'}
      >
        Pay now
      </button>
      {message !== null && <p role="alert">{message}</p>}
      {phase === 'confirming' && <p>Confirming your payment...</p>}
      {orderId !== null && (phase === 'done' || phase === 'paying') && (
        <OrderStatus orderId={orderId} />
      )}
    </section>
  );
}
