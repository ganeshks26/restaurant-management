import { Router } from 'express';
import { z } from 'zod';

import { requireAuth, requireRoles } from '../middleware/auth.js';
import { RestaurantTable, tableStatuses } from '../models/table.model.js';

export const tableRouter = Router();

const tableSchema = z.object({
  tableNumber: z.string().min(1),
  capacity: z.coerce.number().int().min(1),
  floor: z.string().min(1),
  section: z.string().optional(),
  status: z.enum(tableStatuses).optional(),
  isActive: z.boolean().optional(),
});

const tableStatusSchema = z.object({
  status: z.enum(tableStatuses),
});

tableRouter.use(requireAuth);

tableRouter.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const floor = typeof req.query.floor === 'string' ? req.query.floor : undefined;
    const filter: Record<string, unknown> = {};

    if (status && tableStatuses.includes(status as (typeof tableStatuses)[number])) {
      filter.status = status;
    }

    if (floor) {
      filter.floor = floor;
    }

    const tables = await RestaurantTable.find(filter).sort({ floor: 1, tableNumber: 1 });
    res.json({ data: tables });
  } catch (error) {
    next(error);
  }
});

tableRouter.post('/', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = tableSchema.parse(req.body);
    const table = await RestaurantTable.create({
      tableNumber: payload.tableNumber,
      capacity: payload.capacity,
      floor: payload.floor,
      section: payload.section,
      status: payload.status ?? 'available',
      isActive: payload.isActive ?? true,
    });

    res.status(201).json({ data: table });
  } catch (error) {
    next(error);
  }
});

tableRouter.patch('/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = tableSchema.parse(req.body);
    const table = await RestaurantTable.findByIdAndUpdate(
      req.params.id,
      {
        tableNumber: payload.tableNumber,
        capacity: payload.capacity,
        floor: payload.floor,
        section: payload.section,
        status: payload.status ?? 'available',
        isActive: payload.isActive ?? true,
      },
      { new: true, runValidators: true },
    );

    if (!table) {
      res.status(404).json({ message: 'Table not found' });
      return;
    }

    res.json({ data: table });
  } catch (error) {
    next(error);
  }
});

tableRouter.patch('/:id/status', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = tableStatusSchema.parse(req.body);
    const table = await RestaurantTable.findByIdAndUpdate(req.params.id, { status: payload.status }, { new: true, runValidators: true });

    if (!table) {
      res.status(404).json({ message: 'Table not found' });
      return;
    }

    res.json({ data: table });
  } catch (error) {
    next(error);
  }
});

tableRouter.delete('/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const table = await RestaurantTable.findByIdAndDelete(req.params.id);

    if (!table) {
      res.status(404).json({ message: 'Table not found' });
      return;
    }

    res.json({ data: table, message: 'Table deleted' });
  } catch (error) {
    next(error);
  }
});
