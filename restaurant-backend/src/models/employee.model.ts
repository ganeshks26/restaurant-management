import { Schema, model, type HydratedDocument } from 'mongoose';

import { employeeRoles, type EmployeeRole } from '../types/employee.js';

export type EmployeeFields = {
  _id: Schema.Types.ObjectId;
  name: string;
  displayName?: string;
  profileImageUrl?: string;
  email?: string;
  phone?: string;
  role: EmployeeRole;
  passwordHash: string;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type EmployeeDocument = HydratedDocument<EmployeeFields>;

const employeeSchema = new Schema<EmployeeFields>(
  {
    name: { type: String, required: true, trim: true },
    displayName: { type: String, trim: true },
    profileImageUrl: { type: String },
    email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    phone: { type: String, trim: true, unique: true, sparse: true },
    role: { type: String, enum: employeeRoles, required: true, default: 'waiter' },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

export const Employee = model<EmployeeFields>('Employee', employeeSchema);
