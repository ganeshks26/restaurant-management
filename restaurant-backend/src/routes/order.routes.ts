import { Router } from 'express';
import { z } from 'zod';

import { requireAuth, requireRoles } from '../middleware/auth.js';
import { Order, orderItemStatuses, orderStatuses, type OrderItemStatus, type OrderStatus } from '../models/order.model.js';
import { RestaurantTable } from '../models/table.model.js';
import { emitOrderEvent } from '../realtime/socket.js';

export const orderRouter = Router();

const orderItemSchema = z.object({
  menuItemId: z.string().optional(),
  name: z.string().min(1),
  quantity: z.coerce.number().int().min(1),
  price: z.coerce.number().min(0),
  status: z.enum(orderItemStatuses).optional(),
});

const createOrderSchema = z.object({
  tableId: z.string().optional(),
  tableNumber: z.string().min(1),
  notes: z.string().optional(),
  items: z.array(orderItemSchema).min(1),
});

const updateOrderSchema = z.object({
  notes: z.string().optional(),
  items: z.array(orderItemSchema).min(1),
});

const updateStatusSchema = z.object({
  status: z.enum(orderStatuses),
});

const updateItemStatusSchema = z.object({
  status: z.enum(orderItemStatuses),
});

function normalizeItemStatus(status?: string, fallback: OrderStatus = 'sent_to_kitchen'): OrderItemStatus {
  if (orderItemStatuses.includes(status as OrderItemStatus)) {
    return status as OrderItemStatus;
  }

  if (orderItemStatuses.includes(fallback as OrderItemStatus)) {
    return fallback as OrderItemStatus;
  }

  return 'sent_to_kitchen';
}

function deriveOrderStatus(items: Array<{ status?: string }>, currentStatus: OrderStatus): OrderStatus {
  if (currentStatus === 'paid' || currentStatus === 'cancelled') {
    return currentStatus;
  }

  const statuses = items.map((item) => normalizeItemStatus(item.status, currentStatus));

  if (statuses.length > 0 && statuses.every((status) => status === 'served')) {
    return 'served';
  }

  if (statuses.some((status) => status === 'ready')) {
    return 'ready';
  }

  if (statuses.some((status) => status === 'preparing' || status === 'served')) {
    return 'preparing';
  }

  return 'sent_to_kitchen';
}

function statusesForOrderStatus(status: OrderStatus): OrderItemStatus | null {
  if (orderItemStatuses.includes(status as OrderItemStatus)) {
    return status as OrderItemStatus;
  }

  return null;
}

orderRouter.use(requireAuth);

orderRouter.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const filter: Record<string, unknown> = {};

    if (status && orderStatuses.includes(status as (typeof orderStatuses)[number])) {
      filter.status = status;
    }

    const orders = await Order.find(filter).sort({ createdAt: -1 });
    res.json({ data: orders });
  } catch (error) {
    next(error);
  }
});

orderRouter.get('/:id', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }
    res.json({ data: order });
  } catch (error) {
    next(error);
  }
});

orderRouter.post('/', requireRoles(['manager', 'waiter']), async (req, res, next) => {
  try {
    const payload = createOrderSchema.parse(req.body);
    const total = payload.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const order = await Order.create({
      ...payload,
      items: payload.items.map((item) => ({ ...item, status: 'sent_to_kitchen' })),
      status: 'sent_to_kitchen',
      total,
      createdBy: req.employee?._id,
    });

    if (payload.tableId) {
      await RestaurantTable.findByIdAndUpdate(payload.tableId, { status: 'occupied' });
    }

    emitOrderEvent('order:created', { order });
    res.status(201).json({ data: order });
  } catch (error) {
    next(error);
  }
});

orderRouter.patch('/:id', requireRoles(['manager', 'waiter']), async (req, res, next) => {
  try {
    const payload = updateOrderSchema.parse(req.body);
    const order = await Order.findById(req.params.id);

    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }

    if (order.status !== 'sent_to_kitchen') {
      res.status(409).json({ message: 'Order can only be edited before kitchen starts preparing' });
      return;
    }

    order.set('items', payload.items.map((item) => ({ ...item, status: 'sent_to_kitchen' })));
    order.notes = payload.notes;
    order.total = payload.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    await order.save();

    emitOrderEvent('order:updated', { order });
    res.json({ data: order });
  } catch (error) {
    next(error);
  }
});

orderRouter.patch('/:id/status', requireRoles(['manager', 'waiter', 'kitchen', 'cashier']), async (req, res, next) => {
  try {
    const payload = updateStatusSchema.parse(req.body);
    const order = await Order.findById(req.params.id);

    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }

    const itemStatus = statusesForOrderStatus(payload.status);
    if (itemStatus) {
      order.set('items', order.items.map((item) => ({ ...item.toObject(), status: itemStatus })));
    }
    order.status = payload.status;
    await order.save();

    emitOrderEvent('order:status', { order });
    if (payload.status === 'ready') {
      emitOrderEvent('order:ready', { order });
    }
    res.json({ data: order });
  } catch (error) {
    next(error);
  }
});

orderRouter.patch('/:id/items/:itemIndex/status', requireRoles(['manager', 'waiter', 'kitchen']), async (req, res, next) => {
  try {
    const payload = updateItemStatusSchema.parse(req.body);
    const itemIndex = Number.parseInt(String(req.params.itemIndex), 10);
    const order = await Order.findById(req.params.id);

    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }

    if (!Number.isInteger(itemIndex) || itemIndex < 0 || itemIndex >= order.items.length) {
      res.status(404).json({ message: 'Order item not found' });
      return;
    }

    if (order.status === 'paid' || order.status === 'cancelled') {
      res.status(409).json({ message: 'Paid or cancelled orders cannot be changed' });
      return;
    }

    const role = req.employee?.role;
    if (payload.status === 'served' && role !== 'waiter' && role !== 'manager' && role !== 'owner') {
      res.status(403).json({ message: 'Only captain or manager can mark items served' });
      return;
    }

    if ((payload.status === 'preparing' || payload.status === 'ready') && role !== 'kitchen' && role !== 'manager' && role !== 'owner') {
      res.status(403).json({ message: 'Only kitchen or manager can update kitchen item status' });
      return;
    }

    if (payload.status === 'served') {
      const currentItemStatus = normalizeItemStatus(order.items[itemIndex].status, order.status);
      if (currentItemStatus !== 'ready' && currentItemStatus !== 'served') {
        res.status(409).json({ message: 'Item must be ready before it can be served' });
        return;
      }
    }

    const updatedItems = order.items.map((item, index) => ({
      ...item.toObject(),
      status: index === itemIndex ? payload.status : normalizeItemStatus(item.status, order.status),
    }));

    order.set('items', updatedItems);
    order.status = deriveOrderStatus(updatedItems, order.status);
    await order.save();

    emitOrderEvent('order:updated', { order });
    if (payload.status === 'ready') {
      emitOrderEvent('order:ready', { order });
    }
    res.json({ data: order });
  } catch (error) {
    next(error);
  }
});
