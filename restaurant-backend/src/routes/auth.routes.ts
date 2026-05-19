import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../middleware/auth.js';
import { findEmployeeByIdentifier, sanitizeEmployee, signAuthToken, verifyPassword } from '../services/auth.service.js';

export const authRouter = Router();

const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});

const profileSchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  profileImageUrl: z.string().max(750000).optional(),
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const payload = loginSchema.parse(req.body);
    const employee = await findEmployeeByIdentifier(payload.identifier);

    if (!employee || !employee.isActive) {
      res.status(401).json({ message: 'Invalid login credentials' });
      return;
    }

    const passwordMatches = await verifyPassword(payload.password, employee.passwordHash);

    if (!passwordMatches) {
      res.status(401).json({ message: 'Invalid login credentials' });
      return;
    }

    employee.lastLoginAt = new Date();
    await employee.save();

    res.json({ token: signAuthToken(employee), employee: sanitizeEmployee(employee) });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ employee: sanitizeEmployee(req.employee!) });
});

authRouter.patch('/me/profile', requireAuth, async (req, res, next) => {
  try {
    const payload = profileSchema.parse(req.body);
    const employee = req.employee!;

    employee.displayName = payload.displayName || undefined;
    employee.profileImageUrl = payload.profileImageUrl;
    await employee.save();

    res.json({ employee: sanitizeEmployee(employee) });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/logout', requireAuth, (_req, res) => {
  res.json({ message: 'Logged out' });
});
