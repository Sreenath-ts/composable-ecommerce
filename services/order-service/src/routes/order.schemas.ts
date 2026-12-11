import { z } from 'zod';

const RAZORPAY_ID_MAX_LENGTH = 64;
const SIGNATURE_MAX_LENGTH = 256;

export const verifyBodySchema = z.object({
  razorpay_order_id: z.string().min(1).max(RAZORPAY_ID_MAX_LENGTH),
  razorpay_payment_id: z.string().min(1).max(RAZORPAY_ID_MAX_LENGTH),
  razorpay_signature: z.string().min(1).max(SIGNATURE_MAX_LENGTH),
});

export const orderIdSchema = z.string().min(1).max(RAZORPAY_ID_MAX_LENGTH);
