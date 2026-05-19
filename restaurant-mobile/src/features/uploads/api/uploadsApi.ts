import { apiRequest } from '@/services/api/client';

export type UploadFolder = 'menu' | 'profiles' | 'payment-qrs';

export function uploadImage(token: string, input: { dataUri: string; folder: UploadFolder }) {
  return apiRequest<{ data: { url: string; publicId: string } }>('/uploads/image', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}
