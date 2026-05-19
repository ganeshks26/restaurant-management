import { Schema, model } from 'mongoose';

const menuItemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'MenuCategory' },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, trim: true },
    description: { type: String, trim: true },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true },
);

menuItemSchema.index({ category: 1, name: 1 });

export const MenuItem = model('MenuItem', menuItemSchema);
