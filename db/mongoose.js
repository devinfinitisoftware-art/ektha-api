import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';


async function connect() {
try {
await mongoose.connect(env.MONGO_URI, { dbName: env.MONGO_DB, maxPoolSize: 20 });
logger.info('Mongo connected');
} catch (err) {
logger.error({ err }, 'Mongo connection error, retrying in 5s');
setTimeout(connect, 5000);
}
}


mongoose.connection.on('error', (err) => logger.error({ err }, 'Mongo error'));
mongoose.connection.on('disconnected', () => logger.warn('Mongo disconnected'));


connect();