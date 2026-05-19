import { apiRequest } from '@/services/api/client';

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning';

export type RestaurantTable = {
  _id: string;
  tableNumber: string;
  capacity: number;
  floor: string;
  section?: string;
  status: TableStatus;
  isActive: boolean;
};

export type TableInput = {
  tableNumber: string;
  capacity: number;
  floor: string;
  section?: string;
  status?: TableStatus;
  isActive?: boolean;
};

type TableFilters = {
  floor?: string;
  status?: TableStatus;
};

function buildQuery(filters?: TableFilters) {
  const params = new URLSearchParams();

  if (filters?.floor) {
    params.set('floor', filters.floor);
  }

  if (filters?.status) {
    params.set('status', filters.status);
  }

  const query = params.toString();
  return query ? '?' + query : '';
}

export function getTables(token: string, filters?: TableFilters) {
  return apiRequest<{ data: RestaurantTable[] }>(`/tables${buildQuery(filters)}`, { token });
}

export function createTable(token: string, input: TableInput) {
  return apiRequest<{ data: RestaurantTable }>('/tables', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function updateTable(token: string, tableId: string, input: TableInput) {
  return apiRequest<{ data: RestaurantTable }>(`/tables/${tableId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
}

export function updateTableStatus(token: string, tableId: string, status: TableStatus) {
  return apiRequest<{ data: RestaurantTable }>(`/tables/${tableId}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status }),
  });
}

export function deleteTable(token: string, tableId: string) {
  return apiRequest<{ data: RestaurantTable; message: string }>(`/tables/${tableId}`, {
    method: 'DELETE',
    token,
  });
}
