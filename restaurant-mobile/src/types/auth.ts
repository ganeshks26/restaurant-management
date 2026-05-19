export type EmployeeRole = 'owner' | 'manager' | 'cashier' | 'waiter' | 'kitchen' | 'inventory';

export type Employee = {
  id: string;
  name: string;
  displayName?: string;
  profileImageUrl?: string;
  email?: string;
  phone?: string;
  role: EmployeeRole;
  isActive: boolean;
};

export type AuthSession = {
  token: string;
  employee: Employee;
};
