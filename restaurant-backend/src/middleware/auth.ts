import type { RequestHandler } from 'express';

import { Employee, type EmployeeDocument } from '../models/employee.model.js';
import { verifyAuthToken } from '../services/auth.service.js';
import type { EmployeeRole } from '../types/employee.js';

declare module 'express-serve-static-core' {
  interface Request {
    employee?: EmployeeDocument;
  }
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const header = req.header('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (!token) {
      res.status(401).json({ message: 'Authentication token is required' });
      return;
    }

    const payload = verifyAuthToken(token);
    const employee = await Employee.findById(payload.sub);

    if (!employee || !employee.isActive) {
      res.status(401).json({ message: 'Employee account is not active' });
      return;
    }

    req.employee = employee;
    next();
  } catch (_error) {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};

export function requireRoles(roles: EmployeeRole[]): RequestHandler {
  return (req, res, next) => {
    if (!req.employee) {
      res.status(401).json({ message: 'Authentication is required' });
      return;
    }

    if (req.employee.role === 'owner' || roles.includes(req.employee.role)) {
      next();
      return;
    }

    res.status(403).json({ message: 'You do not have permission to perform this action' });
  };
}
