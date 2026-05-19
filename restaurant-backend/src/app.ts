import cors from 'cors';
import express from 'express';
import morgan from 'morgan';

import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { authRouter } from './routes/auth.routes.js';
import { billRouter } from './routes/bill.routes.js';
import { employeeRouter } from './routes/employee.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { menuRouter } from './routes/menu.routes.js';
import { orderRouter } from './routes/order.routes.js';
import { paymentQrRouter } from './routes/paymentQr.routes.js';
import { restaurantRouter } from './routes/restaurant.routes.js';
import { tableRouter } from './routes/table.routes.js';
import { uploadRouter } from './routes/upload.routes.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN }));
  app.use(express.json({ limit: '8mb' }));
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/employees', employeeRouter);
  app.use('/api/restaurants', restaurantRouter);
  app.use('/api/tables', tableRouter);
  app.use('/api/menu-items', menuRouter);
  app.use('/api/orders', orderRouter);
  app.use('/api/bills', billRouter);
  app.use('/api/payment-qrs', paymentQrRouter);
  app.use('/api/uploads', uploadRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
