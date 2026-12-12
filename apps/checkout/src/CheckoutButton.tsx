import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@composable/ui';
import { createOrder, verifyPayment } from './order-api';
import { loadRazorpayCheckout, openRazorpay, type RazorpaySuccess } from './razorpay-script';

const CHECKOUT_NAME = 'Composable Commerce';

type Phase = 'idle' | 'starting' | 'paying' | 'confirming' | 'error';

const phaseLabels: Partial<Record<Phase, string>> = {
  starting: 'Preparing your payment...',
  paying: 'Complete the payment in the popup.',
  confirming: 'Confirming your payment...',
};

export function CheckoutButton() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function start() {
    setPhase('starting');
    setMessage(null);
    try {
      const order = await createOrder();
      await loadRazorpayCheckout();
      setPhase('paying');
      openRazorpay({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: CHECKOUT_NAME,
        handler: (response) => void confirm(response, order.orderId),
        modal: { ondismiss: () => setPhase('idle') },
      });
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Checkout could not start');
      setPhase('error');
    }
  }

  // The browser's success is only a claim; the server checks the signature before we show success.
  async function confirm(response: RazorpaySuccess, orderId: string) {
    setPhase('confirming');
    try {
      await verifyPayment(response);
      navigate(`orders/${encodeURIComponent(orderId)}`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Payment could not be confirmed');
      setPhase('error');
    }
  }

  const busy = phase === 'starting' || phase === 'paying' || phase === 'confirming';

  return (
    <div className="flex flex-col gap-3">
      <Button onClick={() => void start()} disabled={busy}>
        {busy ? 'Processing...' : 'Pay now'}
      </Button>
      {phaseLabels[phase] !== undefined && (
        <p role="status" className="text-sm text-muted">
          {phaseLabels[phase]}
        </p>
      )}
      {message !== null && (
        <p role="alert" className="rounded-control bg-danger-100 px-3 py-2 text-sm text-danger-800">
          {message}
        </p>
      )}
    </div>
  );
}
