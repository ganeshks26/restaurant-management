import { Schema, model } from 'mongoose';

export const tableStatuses = ['available', 'occupied', 'reserved', 'cleaning'] as const;
export type TableStatus = (typeof tableStatuses)[number];

const tableSchema = new Schema(
  {
    tableNumber: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1 },
    floor: { type: String, required: true, trim: true },
    section: { type: String, trim: true },
    status: { type: String, enum: tableStatuses, default: 'available' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

tableSchema.index({ tableNumber: 1, floor: 1 }, { unique: true });

export const RestaurantTable = model('RestaurantTable', tableSchema);
