// Razorpay's own script is the only way to get the hosted checkout popup; it cannot come from npm.
const CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayOptions {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  handler: (response: RazorpaySuccess) => void;
  modal?: { ondismiss?: () => void };
}

interface RazorpayInstance {
  open(): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;

// Loads the script once per page; later calls reuse the same promise.
export function loadRazorpayCheckout(): Promise<void> {
  if (window.Razorpay !== undefined) {
    return Promise.resolve();
  }
  if (loading === null) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CHECKOUT_SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        loading = null;
        reject(new Error('Could not load the payment window'));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

export function openRazorpay(options: RazorpayOptions): void {
  if (window.Razorpay === undefined) {
    throw new Error('Payment window is not loaded');
  }
  new window.Razorpay(options).open();
}
