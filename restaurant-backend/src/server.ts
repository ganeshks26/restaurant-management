import { createServer } from 'http';

import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { initializeSocket } from './realtime/socket.js';

async function bootstrap() {
  await connectDatabase();
  const app = createApp();
  const server = createServer(app);
  initializeSocket(server);

  server.listen(env.PORT, () => {
    console.log('API server running on http://localhost:' + env.PORT);
    console.log('Socket server ready on ws://localhost:' + env.PORT);
  });
}

bootstrap().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
