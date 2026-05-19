import { apiRequest } from '@/services/api/client';

export type RestaurantSettings = {
  _id: string;
  key: string;
  name: string;
  phone?: string;
  address?: string;
};

export type RestaurantSettingsInput = {
  name: string;
  phone?: string;
  address?: string;
};

export function getRestaurantSettings(token: string) {
  return apiRequest<{ data: RestaurantSettings | null }>('/restaurants/settings', { token });
}

export function updateRestaurantSettings(token: string, input: RestaurantSettingsInput) {
  return apiRequest<{ data: RestaurantSettings }>('/restaurants/settings', {
    method: 'PUT',
    token,
    body: JSON.stringify(input),
  });
}
