import { apiRequest } from '@/services/api/client';
import type { AuthSession, Employee } from '@/types/auth';

type LoginInput = {
  identifier: string;
  password: string;
};

export type UpdateProfileInput = {
  displayName?: string;
  profileImageUrl?: string;
};

export function loginEmployee(input: LoginInput) {
  return apiRequest<AuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getCurrentEmployee(token: string) {
  return apiRequest<{ employee: Employee }>('/auth/me', { token });
}

export function updateCurrentEmployeeProfile(token: string, input: UpdateProfileInput) {
  return apiRequest<{ employee: Employee }>('/auth/me/profile', {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
}

export function logoutEmployee(token: string) {
  return apiRequest<{ message: string }>('/auth/logout', { method: 'POST', token });
}
