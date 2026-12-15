import { model, Schema, type InferSchemaType } from 'mongoose';
import { ORDER_STATUSES } from '@composable/shared-types';

const orderLineSchema = new Schema(
  {
    sku: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    reservedQty: { type: Number, min: 0 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    linePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

// Money is integer paise, the same unit the cart and Razorpay use.
const orderSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    lines: { type: [orderLineSchema], required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: 'INR' },
    status: { type: String, required: true, enum: ORDER_STATUSES, default: 'pending' },
    razorpayOrderId: { type: String, required: true, unique: true },
    paymentId: { type: String },
    // The sales heatmap buckets orders by this time. Orders paid before it existed fall back to updatedAt.
    paidAt: { type: Date },
    expiresAt: { type: Date },
    // Set after order.paid is written to the stream. A retry of a failed publish checks this flag.
    paidEventPublished: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false },
);

export type OrderRecord = InferSchemaType<typeof orderSchema>;

export const OrderModel = model('Order', orderSchema);
