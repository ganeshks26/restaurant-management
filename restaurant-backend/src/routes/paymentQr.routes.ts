import { Router } from 'express';
import { z } from 'zod';

import { requireAuth, requireRoles } from '../middleware/auth.js';
import { PaymentQr } from '../models/paymentQr.model.js';

export const paymentQrRouter = Router();

const paymentQrSchema = z.object({
  label: z.string().min(1),
  imageUrl: z.string().min(1),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

paymentQrRouter.use(requireAuth);

async function clearDefaultQr() {
  await PaymentQr.updateMany({}, { isDefault: false });
}

paymentQrRouter.get('/', async (_req, res, next) => {
  try {
    const qrs = await PaymentQr.find().sort({ isDefault: -1, createdAt: -1 });
    res.json({ data: qrs });
  } catch (error) {
    next(error);
  }
});

paymentQrRouter.post('/', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = paymentQrSchema.parse(req.body);

    if (payload.isDefault) {
      await clearDefaultQr();
    }

    const qr = await PaymentQr.create({
      label: payload.label,
      imageUrl: payload.imageUrl,
      isDefault: payload.isDefault ?? false,
      isActive: payload.isActive ?? true,
    });

    res.status(201).json({ data: qr });
  } catch (error) {
    next(error);
  }
});

paymentQrRouter.patch('/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const payload = paymentQrSchema.parse(req.body);

    if (payload.isDefault) {
      await clearDefaultQr();
    }

    const qr = await PaymentQr.findByIdAndUpdate(
      req.params.id,
      {
        label: payload.label,
        imageUrl: payload.imageUrl,
        isDefault: payload.isDefault ?? false,
        isActive: payload.isActive ?? true,
      },
      { new: true, runValidators: true },
    );

    if (!qr) {
      res.status(404).json({ message: 'QR code not found' });
      return;
    }

    res.json({ data: qr });
  } catch (error) {
    next(error);
  }
});

paymentQrRouter.delete('/:id', requireRoles(['manager']), async (req, res, next) => {
  try {
    const qr = await PaymentQr.findByIdAndDelete(req.params.id);

    if (!qr) {
      res.status(404).json({ message: 'QR code not found' });
      return;
    }

    res.json({ data: qr, message: 'QR code deleted' });
  } catch (error) {
    next(error);
  }
});
