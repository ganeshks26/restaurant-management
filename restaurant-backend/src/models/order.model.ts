import { Schema, model } from 'mongoose';

export const orderStatuses = ['sent_to_kitchen', 'preparing', 'ready', 'served', 'paid', 'cancelled'] as const;
export type OrderStatus = (typeof orderStatuses)[number];
export const orderItemStatuses = ['sent_to_kitchen', 'preparing', 'ready', 'served'] as const;
export type OrderItemStatus = (typeof orderItemStatuses)[number];

const orderItemSchema = new Schema(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem' },
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    status: { type: String, enum: orderItemStatuses, default: 'sent_to_kitchen' },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    tableId: { type: Schema.Types.ObjectId, ref: 'RestaurantTable' },
    tableNumber: { type: String, required: true, trim: true },
    status: { type: String, enum: orderStatuses, default: 'sent_to_kitchen' },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
    items: { type: [orderItemSchema], default: [] },
    total: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Employee' },
  },
  { timestamps: true },
);

export const Order = model('Order', orderSchema);
