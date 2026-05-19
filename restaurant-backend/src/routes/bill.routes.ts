import { Router } from 'express';
import { z } from 'zod';

import { requireAuth, requireRoles } from '../middleware/auth.js';
import { Bill, discountTypes, paymentMethods } from '../models/bill.model.js';
import { Order } from '../models/order.model.js';
import { PaymentQr } from '../models/paymentQr.model.js';
import { RestaurantTable } from '../models/table.model.js';
import { emitOrderEvent } from '../realtime/socket.js';

export const billRouter = Router();

const billPreviewSchema = z.object({
  tableId: z.string().min(1),
  discountType: z.enum(discountTypes).default('none'),
  discountValue: z.coerce.number().min(0).default(0),
});

const payBillSchema = billPreviewSchema.extend({
  paymentMethod: z.enum(paymentMethods),
  paymentQrId: z.string().optional(),
});

billRouter.use(requireAuth, requireRoles(['manager', 'cashier']));

function calculateDiscount(subtotal: number, discountType: (typeof discountTypes)[number], discountValue: number) {
  if (discountType === 'flat') {
    return Math.min(subtotal, discountValue);
  }

  if (discountType === 'percent') {
    return Math.min(subtotal, (subtotal * discountValue) / 100);
  }

  return 0;
}

async function getBillableOrders(tableId: string) {
  return Order.find({
    tableId,
    status: 'served',
    paymentStatus: { $ne: 'paid' },
  }).sort({ createdAt: 1 });
}

function buildBillItems(orders: Awaited<ReturnType<typeof getBillableOrders>>) {
  return orders.flatMap((order) =>
    order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      total: item.quantity * item.price,
    })),
  );
}

async function buildPreview(tableId: string, discountType: (typeof discountTypes)[number], discountValue: number) {
  const table = await RestaurantTable.findById(tableId);
  const orders = await getBillableOrders(tableId);
  const subtotal = orders.reduce((sum, order) => sum + order.total, 0);
  const discountAmount = calculateDiscount(subtotal, discountType, discountValue);

  return {
    table,
    orders,
    items: buildBillItems(orders),
    subtotal,
    discountType,
    discountValue,
    discountAmount,
    total: Math.max(0, subtotal - discountAmount),
  };
}

billRouter.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const filter = status ? { status } : {};
    const bills = await Bill.find(filter).sort({ createdAt: -1 });
    res.json({ data: bills });
  } catch (error) {
    next(error);
  }
});

billRouter.get('/open-tables', async (_req, res, next) => {
  try {
    const orders = await Order.find({ status: 'served', paymentStatus: { $ne: 'paid' } }).sort({ createdAt: 1 });
    const tableMap = new Map<string, { tableId?: string; tableNumber: string; orderCount: number; subtotal: number }>();

    orders.forEach((order) => {
      const key = String(order.tableId ?? order.tableNumber);
      const current = tableMap.get(key) ?? {
        tableId: order.tableId ? String(order.tableId) : undefined,
        tableNumber: order.tableNumber,
        orderCount: 0,
        subtotal: 0,
      };
      current.orderCount += 1;
      current.subtotal += order.total;
      tableMap.set(key, current);
    });

    res.json({ data: Array.from(tableMap.values()) });
  } catch (error) {
    next(error);
  }
});

billRouter.post('/preview', async (req, res, next) => {
  try {
    const payload = billPreviewSchema.parse(req.body);
    const preview = await buildPreview(payload.tableId, payload.discountType, payload.discountValue);

    if (!preview.table) {
      res.status(404).json({ message: 'Table not found' });
      return;
    }

    res.json({ data: preview });
  } catch (error) {
    next(error);
  }
});

billRouter.post('/pay', async (req, res, next) => {
  try {
    const payload = payBillSchema.parse(req.body);
    const preview = await buildPreview(payload.tableId, payload.discountType, payload.discountValue);

    if (!preview.table) {
      res.status(404).json({ message: 'Table not found' });
      return;
    }

    if (preview.orders.length === 0) {
      res.status(409).json({ message: 'No served unpaid orders found for this table' });
      return;
    }

    if (payload.paymentMethod === 'upi' && payload.paymentQrId) {
      const qr = await PaymentQr.findById(payload.paymentQrId);
      if (!qr || !qr.isActive) {
        res.status(400).json({ message: 'Selected QR code is not available' });
        return;
      }
    }

    const bill = await Bill.create({
      tableId: preview.table._id,
      tableNumber: preview.table.tableNumber,
      orderIds: preview.orders.map((order) => order._id),
      items: preview.items,
      subtotal: preview.subtotal,
      discountType: preview.discountType,
      discountValue: preview.discountValue,
      discountAmount: preview.discountAmount,
      total: preview.total,
      paymentMethod: payload.paymentMethod,
      paymentQrId: payload.paymentQrId,
      createdBy: req.employee?._id,
    });

    await Order.updateMany({ _id: { $in: bill.orderIds } }, { status: 'paid', paymentStatus: 'paid' });
    await RestaurantTable.findByIdAndUpdate(preview.table._id, { status: 'available' });
    emitOrderEvent('bill:paid', { bill });

    res.status(201).json({ data: bill });
  } catch (error) {
    next(error);
  }
});
