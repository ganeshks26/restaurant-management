import { Router } from 'express';
import { z } from 'zod';

import { requireAuth, requireRoles } from '../middleware/auth.js';
import { MenuCategory } from '../models/menuCategory.model.js';
import { MenuItem } from '../models/menuItem.model.js';
import { emitMenuEvent } from '../realtime/socket.js';

export const menuRouter = Router();

const categorySchema = z.object({
  name: z.string().min(1),
  sortOrder: z.coerce.number().optional(),
  isActive: z.boolean().optional(),
});

const menuItemSchema = z.object({
  name: z.string().min(1),
  categoryId: z.string().optional(),
  category: z.string().min(1),
  price: z.coerce.number().min(0),
  imageUrl: z.string().optional(),
  description: z.string().optional(),
  isAvailable: z.boolean().optional(),
});

const availabilitySchema = z.object({
  isAvailable: z.boolean(),
});

menuRouter.use(requireAuth);

menuRouter.get('/categories', async (_req, res, next) => {
  try {
    const categories = await MenuCategory.find().sort({ sortOrder: 1, name: 1 });
    res.json({ data: categories });
  } catch (error) {
    next(error);
  }
});

menuRouter.post('/categories', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = categorySchema.parse(req.body);
    const category = await MenuCategory.create({
      name: payload.name,
      sortOrder: payload.sortOrder ?? 0,
      isActive: payload.isActive ?? true,
    });
    emitMenuEvent('menu:updated', { action: 'category:created', category });
    res.status(201).json({ data: category });
  } catch (error) {
    next(error);
  }
});

menuRouter.patch('/categories/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = categorySchema.parse(req.body);
    const category = await MenuCategory.findByIdAndUpdate(
      req.params.id,
      { name: payload.name, sortOrder: payload.sortOrder ?? 0, isActive: payload.isActive ?? true },
      { new: true, runValidators: true },
    );
    if (!category) {
      res.status(404).json({ message: 'Category not found' });
      return;
    }
    await MenuItem.updateMany({ categoryId: category._id }, { category: category.name });
    emitMenuEvent('menu:updated', { action: 'category:updated', category });
    res.json({ data: category });
  } catch (error) {
    next(error);
  }
});

menuRouter.delete('/categories/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const category = await MenuCategory.findById(req.params.id);

    if (!category) {
      res.status(404).json({ message: 'Category not found' });
      return;
    }

    const usedByItems = await MenuItem.countDocuments({
      $or: [{ categoryId: category._id }, { category: category.name }],
    });

    if (usedByItems > 0) {
      res.status(409).json({ message: 'Delete menu items in this category before deleting the category' });
      return;
    }

    await category.deleteOne();
    emitMenuEvent('menu:updated', { action: 'category:deleted', category });
    res.json({ data: category, message: 'Category deleted' });
  } catch (error) {
    next(error);
  }
});

menuRouter.patch('/categories/:id/status', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = z.object({ isActive: z.boolean() }).parse(req.body);
    const category = await MenuCategory.findByIdAndUpdate(req.params.id, { isActive: payload.isActive }, { new: true, runValidators: true });

    if (!category) {
      res.status(404).json({ message: 'Category not found' });
      return;
    }

    emitMenuEvent('menu:updated', { action: 'category:status', category });
    res.json({ data: category });
  } catch (error) {
    next(error);
  }
});

menuRouter.get('/', async (req, res, next) => {
  try {
    const availableOnly = req.query.available === 'true';
    const filter: Record<string, unknown> = {};
    if (availableOnly) {
      filter.isAvailable = true;
    }
    const menuItems = await MenuItem.find(filter).sort({ category: 1, name: 1 });
    res.json({ data: menuItems });
  } catch (error) {
    next(error);
  }
});

menuRouter.post('/', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = menuItemSchema.parse(req.body);
    const menuItem = await MenuItem.create({
      name: payload.name,
      categoryId: payload.categoryId,
      category: payload.category,
      price: payload.price,
      imageUrl: payload.imageUrl,
      description: payload.description,
      isAvailable: payload.isAvailable ?? true,
    });
    emitMenuEvent('menu:updated', { action: 'item:created', item: menuItem });
    res.status(201).json({ data: menuItem });
  } catch (error) {
    next(error);
  }
});

menuRouter.patch('/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = menuItemSchema.parse(req.body);
    const menuItem = await MenuItem.findByIdAndUpdate(
      req.params.id,
      {
        name: payload.name,
        categoryId: payload.categoryId,
        category: payload.category,
        price: payload.price,
        imageUrl: payload.imageUrl,
        description: payload.description,
        isAvailable: payload.isAvailable ?? true,
      },
      { new: true, runValidators: true },
    );
    if (!menuItem) {
      res.status(404).json({ message: 'Menu item not found' });
      return;
    }
    emitMenuEvent('menu:updated', { action: 'item:updated', item: menuItem });
    res.json({ data: menuItem });
  } catch (error) {
    next(error);
  }
});

menuRouter.patch('/:id/availability', requireRoles(['manager', 'waiter']), async (req, res, next) => {
  try {
    const payload = availabilitySchema.parse(req.body);
    const menuItem = await MenuItem.findByIdAndUpdate(req.params.id, { isAvailable: payload.isAvailable }, { new: true, runValidators: true });
    if (!menuItem) {
      res.status(404).json({ message: 'Menu item not found' });
      return;
    }
    emitMenuEvent('menu:updated', { action: 'item:availability', item: menuItem });
    res.json({ data: menuItem });
  } catch (error) {
    next(error);
  }
});

menuRouter.delete('/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const menuItem = await MenuItem.findByIdAndDelete(req.params.id);

    if (!menuItem) {
      res.status(404).json({ message: 'Menu item not found' });
      return;
    }

    emitMenuEvent('menu:updated', { action: 'item:deleted', item: menuItem });
    res.json({ data: menuItem, message: 'Menu item deleted' });
  } catch (error) {
    next(error);
  }
});
