import { Schema, model } from 'mongoose';

const restaurantSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
  },
  { timestamps: true },
);

export const Restaurant = model('Restaurant', restaurantSchema);
