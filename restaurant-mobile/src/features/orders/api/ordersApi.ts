import { apiRequest } from '@/services/api/client';

export type OrderStatus = 'sent_to_kitchen' | 'preparing' | 'ready' | 'served' | 'paid' | 'cancelled';
export type OrderItemStatus = 'sent_to_kitchen' | 'preparing' | 'ready' | 'served';

export type OrderItem = {
  menuItemId?: string;
  name: string;
  quantity: number;
  price: number;
  status?: OrderItemStatus;
};

export type RestaurantOrder = {
  _id: string;
  tableId?: string;
  tableNumber: string;
  status: OrderStatus;
  paymentStatus: string;
  items: OrderItem[];
  total: number;
  notes?: string;
  createdAt: string;
};

export type CreateOrderInput = {
  tableId?: string;
  tableNumber: string;
  notes?: string;
  items: OrderItem[];
};

export function getOrders(token: string, status?: OrderStatus) {
  const query = status ? `?status=${status}` : '';
  return apiRequest<{ data: RestaurantOrder[] }>(`/orders${query}`, { token });
}

export function createOrder(token: string, input: CreateOrderInput) {
  return apiRequest<{ data: RestaurantOrder }>('/orders', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function updateOrderStatus(token: string, orderId: string, status: OrderStatus) {
  return apiRequest<{ data: RestaurantOrder }>(`/orders/${orderId}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status }),
  });
}

export function updateOrderItemStatus(token: string, orderId: string, itemIndex: number, status: OrderItemStatus) {
  return apiRequest<{ data: RestaurantOrder }>(`/orders/${orderId}/items/${itemIndex}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status }),
  });
}

export function updateOrder(token: string, orderId: string, input: { notes?: string; items: OrderItem[] }) {
  return apiRequest<{ data: RestaurantOrder }>(`/orders/${orderId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
}
