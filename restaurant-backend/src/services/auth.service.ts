import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';

import { env } from '../config/env.js';
import { Employee, type EmployeeDocument } from '../models/employee.model.js';

type JwtPayload = {
  sub: string;
  role: EmployeeDocument['role'];
};

export function sanitizeEmployee(employee: EmployeeDocument) {
  return {
    id: employee._id.toString(),
    name: employee.name,
    displayName: employee.displayName,
    profileImageUrl: employee.profileImageUrl,
    email: employee.email,
    phone: employee.phone,
    role: employee.role,
    isActive: employee.isActive,
  };
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return bcrypt.compare(password, passwordHash);
}

export function signAuthToken(employee: EmployeeDocument) {
  const payload: JwtPayload = { sub: employee._id.toString(), role: employee.role };
  const options: SignOptions = { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyAuthToken(token: string) {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

export async function findEmployeeByIdentifier(identifier: string) {
  const normalized = identifier.trim().toLowerCase();
  return Employee.findOne({
    $or: [{ email: normalized }, { phone: identifier.trim() }],
  });
}
