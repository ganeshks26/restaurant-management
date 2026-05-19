import { Schema, model } from 'mongoose';

const paymentQrSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    imageUrl: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const PaymentQr = model('PaymentQr', paymentQrSchema);
