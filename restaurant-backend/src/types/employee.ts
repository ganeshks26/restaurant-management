export const employeeRoles = ['owner', 'manager', 'cashier', 'waiter', 'kitchen', 'inventory'] as const;

export type EmployeeRole = (typeof employeeRoles)[number];
