import { Router } from 'express';
import { z } from 'zod';

import { requireAuth, requireRoles } from '../middleware/auth.js';
import { Restaurant } from '../models/restaurant.model.js';

export const restaurantRouter = Router();

const restaurantSettingsSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  address: z.string().optional(),
});

restaurantRouter.use(requireAuth);

restaurantRouter.get('/settings', async (_req, res, next) => {
  try {
    const restaurant = await Restaurant.findOne({ key: 'default' });
    res.json({ data: restaurant });
  } catch (error) {
    next(error);
  }
});

restaurantRouter.put('/settings', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = restaurantSettingsSchema.parse(req.body);
    const restaurant = await Restaurant.findOneAndUpdate(
      { key: 'default' },
      {
        key: 'default',
        name: payload.name,
        phone: payload.phone,
        address: payload.address,
      },
      { new: true, upsert: true, runValidators: true },
    );

    res.json({ data: restaurant });
  } catch (error) {
    next(error);
  }
});
