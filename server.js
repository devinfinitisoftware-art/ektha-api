// server.js
import app from './app.js';
import { env } from './config/env.js';
import { setIO, setupSocketIO } from './socket.js';
import { logger } from './utils/logger.js';
import http from 'http';

const server = http.createServer(app);

const io = setupSocketIO(server);
setIO(io); 

server.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'API listening with Socket.IO');
});

const shutdown = () => {
  logger.info('Shutting down server...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  
  setTimeout(() => {
    logger.error('Force shutdown');
    process.exit(1);
  }, 10000);
};

process.on('unhandledRejection', (err) => {
  logger.error({ err }, 'UnhandledRejection');
  server.close(() => process.exit(1));
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'UncaughtException');
  process.exit(1);
});

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);