import { apiRequest } from '@/services/api/client';
import type { Employee, EmployeeRole } from '@/types/auth';

export type CreateEmployeeInput = {
  name: string;
  email?: string;
  phone?: string;
  role: EmployeeRole;
  password: string;
  isActive?: boolean;
};

export type UpdateEmployeeInput = Omit<CreateEmployeeInput, 'password'> & {
  isActive: boolean;
};

export function getEmployees(token: string) {
  return apiRequest<{ data: Employee[] }>('/employees', { token });
}

export function createEmployee(token: string, input: CreateEmployeeInput) {
  return apiRequest<{ data: Employee }>('/employees', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function updateEmployee(token: string, employeeId: string, input: UpdateEmployeeInput) {
  return apiRequest<{ data: Employee }>(`/employees/${employeeId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
}

export function resetEmployeePassword(token: string, employeeId: string, password: string) {
  return apiRequest<{ data: Employee; message: string }>(`/employees/${employeeId}/password`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ password }),
  });
}
