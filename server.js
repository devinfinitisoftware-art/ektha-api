import app from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';


const server = app.listen(env.PORT, () => {
logger.info({ port: env.PORT }, 'API listening');
});


process.on('unhandledRejection', (err) => {
logger.error({ err }, 'UnhandledRejection');
server.close(() => process.exit(1));
});
process.on('uncaughtException', (err) => {
logger.error({ err }, 'UncaughtException');
process.exit(1);
});