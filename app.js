import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import crypto from 'node:crypto';
import 'express-async-errors';


import './db/mongoose.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import apiRouter from './routes/index.js';
import { errorHandler } from './middleware/error.js';
import './subscribers/notifications.subscriber.js';


const app = express();
app.set('trust proxy', 1);
app.use(helmet());
// app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }));

// ensure this cors setup works with multiple origins --> by talha
// const allowedOrigins = env.CORS_ORIGIN.split(',');

// app.use(
//   cors({
//     origin: (origin, callback) => {
//       if (!origin) return callback(null, true);

//       if (allowedOrigins.includes(origin)) {
//         callback(null, true);
//       } else {
//         callback(new Error(`CORS blocked: ${origin} not allowed`));
//       }
//     },
//     credentials: true,
//   })
// );

// for deployment purpose for now ---> by talha
app.use(cors())

app.use(compression());
// remove limit or set higher if needed by talha
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(
  pinoHttp({
    logger,
    autoLogging: { ignorePaths: ['/health'] },
    genReqId: (req) => req.headers['x-request-id'] || crypto.randomUUID(),
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url,
          remoteAddress: req.socket?.remoteAddress,
        };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
      err(err) {
        return {
          type: err.type,
          message: err.message,
          stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
        };
      },
    },
    customLogLevel(res, err) {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    customReceivedMessage(req) {
      return `--> ${req.method} ${req.url}`;
    },
    customSuccessMessage(res) {
      const req = res?.req;
      return `${req?.method || 'REQ'} ${req?.url || ''} -> ${res?.statusCode ?? ''}`.trim();
    },
    customErrorMessage(err, res) {
      const req = res?.req;
      return `${req?.method || 'ERR'} ${req?.url || ''} -> ${res?.statusCode ?? 500} ${err?.message || ''}`.trim();
    },
  })
);

// Expose request id to clients for easier correlation
app.use((req, res, next) => {
  if (req.id) res.setHeader('x-request-id', req.id);
  next();
});


app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/api', apiRouter);
app.use(errorHandler);


export default app;
