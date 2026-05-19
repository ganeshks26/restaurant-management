import { apiRequest } from '@/services/api/client';

export type PaymentMethod = 'cash' | 'upi' | 'card';
export type DiscountType = 'none' | 'flat' | 'percent';

export type PaymentQr = {
  _id: string;
  label: string;
  imageUrl: string;
  isDefault: boolean;
  isActive: boolean;
};

export type OpenBillTable = {
  tableId?: string;
  tableNumber: string;
  orderCount: number;
  subtotal: number;
};

export type BillItem = {
  name: string;
  quantity: number;
  price: number;
  total: number;
};

export type BillPreview = {
  table: { _id: string; tableNumber: string };
  orders: Array<{ _id: string; total: number }>;
  items: BillItem[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  total: number;
};

export type Bill = {
  _id: string;
  tableNumber: string;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
};

export function getOpenBillTables(token: string) {
  return apiRequest<{ data: OpenBillTable[] }>('/bills/open-tables', { token });
}

export function previewBill(token: string, input: { tableId: string; discountType: DiscountType; discountValue: number }) {
  return apiRequest<{ data: BillPreview }>('/bills/preview', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function payBill(token: string, input: { tableId: string; discountType: DiscountType; discountValue: number; paymentMethod: PaymentMethod; paymentQrId?: string }) {
  return apiRequest<{ data: Bill }>('/bills/pay', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function getPaymentQrs(token: string) {
  return apiRequest<{ data: PaymentQr[] }>('/payment-qrs', { token });
}

export function createPaymentQr(token: string, input: { label: string; imageUrl: string; isDefault?: boolean; isActive?: boolean }) {
  return apiRequest<{ data: PaymentQr }>('/payment-qrs', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function updatePaymentQr(token: string, qrId: string, input: { label: string; imageUrl: string; isDefault?: boolean; isActive?: boolean }) {
  return apiRequest<{ data: PaymentQr }>(`/payment-qrs/${qrId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
}

export function deletePaymentQr(token: string, qrId: string) {
  return apiRequest<{ data: PaymentQr; message: string }>(`/payment-qrs/${qrId}`, {
    method: 'DELETE',
    token,
  });
}
