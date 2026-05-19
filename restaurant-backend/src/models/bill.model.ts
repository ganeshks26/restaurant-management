import { Schema, model } from 'mongoose';

export const paymentMethods = ['cash', 'upi', 'card'] as const;
export const discountTypes = ['none', 'flat', 'percent'] as const;

const billItemSchema = new Schema(
  {
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const billSchema = new Schema(
  {
    tableId: { type: Schema.Types.ObjectId, ref: 'RestaurantTable' },
    tableNumber: { type: String, required: true, trim: true },
    orderIds: [{ type: Schema.Types.ObjectId, ref: 'Order' }],
    items: { type: [billItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discountType: { type: String, enum: discountTypes, default: 'none' },
    discountValue: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: paymentMethods, required: true },
    paymentQrId: { type: Schema.Types.ObjectId, ref: 'PaymentQr' },
    status: { type: String, enum: ['paid'], default: 'paid' },
    paidAt: { type: Date, default: Date.now },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Employee' },
  },
  { timestamps: true },
);

export const Bill = model('Bill', billSchema);
