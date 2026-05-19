import { Schema, model } from 'mongoose';

const menuCategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const MenuCategory = model('MenuCategory', menuCategorySchema);
