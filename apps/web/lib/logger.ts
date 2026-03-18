import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  // pino-pretty uses worker threads which can crash in Next.js dev
  // Use plain JSON logging instead
});

export default logger;
