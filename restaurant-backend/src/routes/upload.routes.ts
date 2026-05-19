import { Router } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';

import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';

export const uploadRouter = Router();

const uploadSchema = z.object({
  dataUri: z.string().min(1),
  folder: z.enum(['menu', 'profiles', 'payment-qrs']).default('menu'),
});

function ensureCloudinaryConfigured() {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary is not configured');
  }

  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });
}

uploadRouter.use(requireAuth);

uploadRouter.post('/image', async (req, res, next) => {
  try {
    ensureCloudinaryConfigured();
    const payload = uploadSchema.parse(req.body);
    const result = await cloudinary.uploader.upload(payload.dataUri, {
      folder: `restaurant-management/${payload.folder}`,
      resource_type: 'image',
      overwrite: false,
    });

    res.status(201).json({
      data: {
        url: result.secure_url,
        publicId: result.public_id,
      },
    });
  } catch (error) {
    next(error);
  }
});
