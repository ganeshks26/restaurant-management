import { apiRequest } from '@/services/api/client';

export type MenuCategory = {
  _id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
};

export type MenuItem = {
  _id: string;
  name: string;
  categoryId?: string;
  category: string;
  price: number;
  imageUrl?: string;
  description?: string;
  isAvailable: boolean;
};

export type MenuCategoryInput = {
  name: string;
  sortOrder?: number;
  isActive?: boolean;
};

export type MenuItemInput = {
  name: string;
  categoryId?: string;
  category: string;
  price: number;
  imageUrl?: string;
  description?: string;
  isAvailable?: boolean;
};

export function getMenuCategories(token: string) {
  return apiRequest<{ data: MenuCategory[] }>('/menu-items/categories', { token });
}

export function createMenuCategory(token: string, input: MenuCategoryInput) {
  return apiRequest<{ data: MenuCategory }>('/menu-items/categories', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function updateMenuCategoryStatus(token: string, categoryId: string, isActive: boolean) {
  return apiRequest<{ data: MenuCategory }>(`/menu-items/categories/${categoryId}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ isActive }),
  });
}

export function deleteMenuCategory(token: string, categoryId: string) {
  return apiRequest<{ data: MenuCategory; message: string }>(`/menu-items/categories/${categoryId}`, {
    method: 'DELETE',
    token,
  });
}

export function getMenuItems(token: string, availableOnly = false) {
  return apiRequest<{ data: MenuItem[] }>(`/menu-items${availableOnly ? '?available=true' : ''}`, { token });
}

export function createMenuItem(token: string, input: MenuItemInput) {
  return apiRequest<{ data: MenuItem }>('/menu-items', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export function updateMenuItem(token: string, itemId: string, input: MenuItemInput) {
  return apiRequest<{ data: MenuItem }>(`/menu-items/${itemId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
}

export function updateMenuItemAvailability(token: string, itemId: string, isAvailable: boolean) {
  return apiRequest<{ data: MenuItem }>(`/menu-items/${itemId}/availability`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ isAvailable }),
  });
}

export function deleteMenuItem(token: string, itemId: string) {
  return apiRequest<{ data: MenuItem; message: string }>(`/menu-items/${itemId}`, {
    method: 'DELETE',
    token,
  });
}
