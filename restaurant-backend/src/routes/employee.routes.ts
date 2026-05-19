import { Router } from 'express';
import { z } from 'zod';

import { requireAuth, requireRoles } from '../middleware/auth.js';
import { Employee } from '../models/employee.model.js';
import { hashPassword, sanitizeEmployee } from '../services/auth.service.js';
import { employeeRoles } from '../types/employee.js';

export const employeeRouter = Router();

const createEmployeeSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().min(5).optional(),
  role: z.enum(employeeRoles),
  password: z.string().min(6),
  isActive: z.boolean().optional(),
}).refine((value) => value.email || value.phone, {
  message: 'Email or phone is required',
  path: ['email'],
});

const updateEmployeeSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().min(5).optional(),
  role: z.enum(employeeRoles),
  isActive: z.boolean(),
}).refine((value) => value.email || value.phone, {
  message: 'Email or phone is required',
  path: ['email'],
});

const resetPasswordSchema = z.object({
  password: z.string().min(6),
});

employeeRouter.use(requireAuth, requireRoles(['manager']));

employeeRouter.get('/', async (_req, res, next) => {
  try {
    const employees = await Employee.find().sort({ createdAt: -1 });
    res.json({ data: employees.map(sanitizeEmployee) });
  } catch (error) {
    next(error);
  }
});

employeeRouter.post('/', async (req, res, next) => {
  try {
    const payload = createEmployeeSchema.parse(req.body);
    const passwordHash = await hashPassword(payload.password);
    const employee = await Employee.create({
      name: payload.name,
      email: payload.email?.toLowerCase(),
      phone: payload.phone,
      role: payload.role,
      passwordHash,
      isActive: payload.isActive ?? true,
    });

    res.status(201).json({ data: sanitizeEmployee(employee) });
  } catch (error) {
    next(error);
  }
});

employeeRouter.patch('/:id', async (req, res, next) => {
  try {
    const payload = updateEmployeeSchema.parse(req.body);
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      res.status(404).json({ message: 'Employee not found' });
      return;
    }

    employee.name = payload.name;
    employee.email = payload.email?.toLowerCase();
    employee.phone = payload.phone;
    employee.role = payload.role;
    employee.isActive = payload.isActive;

    await employee.save();
    res.json({ data: sanitizeEmployee(employee) });
  } catch (error) {
    next(error);
  }
});

employeeRouter.patch('/:id/password', async (req, res, next) => {
  try {
    const payload = resetPasswordSchema.parse(req.body);
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      res.status(404).json({ message: 'Employee not found' });
      return;
    }

    employee.passwordHash = await hashPassword(payload.password);
    await employee.save();

    res.json({ data: sanitizeEmployee(employee), message: 'Password updated' });
  } catch (error) {
    next(error);
  }
});
