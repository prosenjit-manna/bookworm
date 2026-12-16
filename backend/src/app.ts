// HTTP app: Express 5 + Apollo Server 5 on /graphql, plus /health (T-4.6, T-4.7), the
// static images in backend/uploads on /uploads and admin image uploads (POST /uploads, T-11.6).

import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { expressMiddleware } from '@as-integrations/express5';
import cors from 'cors';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { env } from './config/env.js';
import { sequelize } from './db/sequelize.js';
import { buildContext, type GraphQLContext } from './graphql/context.js';
import { formatError } from './graphql/errors.js';
import { loggingPlugin } from './graphql/loggingPlugin.js';
import { buildSchema } from './graphql/schema.js';
import { uploadRouter } from './routes/uploads.js';
import { logger } from './utils/logger.js';
import { UPLOADS_DIR, UPLOADS_ROUTE } from './utils/uploads.js';

/** Apollo Sandbox (the /graphql landing page) sends queries from these origins; dev only. */
const SANDBOX_ORIGINS = [
  'https://sandbox.embed.apollographql.com',
  'https://studio.apollographql.com',
];

/** Request id (kept from X-Request-Id when sane) and one log line per request. */
const requestLogger: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  const requestId = incoming && /^[\w-]{1,64}$/.test(incoming) ? incoming : randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  const start = performance.now();
  res.on('finish', () => {
    const fields = {
      status: res.statusCode,
      ms: Math.round(performance.now() - start),
      requestId,
      ...(res.locals.logFields as Record<string, unknown> | undefined),
    };
    const level = res.statusCode >= 500 ? 'error' : 'info';
    // originalUrl keeps the mount path (/graphql); drop the query string.
    logger[level](`${req.method} ${req.originalUrl.split('?')[0]}`, fields);
  });
  next();
};

/** JSON errors for anything that fails before GraphQL (e.g. malformed JSON body). */
const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = typeof error?.status === 'number' && error.status < 500 ? error.status : 500;
  if (status === 500)
    logger.error('Unhandled HTTP error', { error: error?.stack ?? String(error) });
  res.status(status).json({
    errors: [
      {
        message:
          status === 500
            ? 'Something went wrong on our side. Please try again.'
            : 'The request is not valid.',
        extensions: { code: status === 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST' },
      },
    ],
  });
};

export async function createApp() {
  const app = express();
  const httpServer = createServer(app);

  const apollo = new ApolloServer<GraphQLContext>({
    schema: buildSchema(),
    formatError,
    includeStacktraceInErrorResponses: false,
    introspection: env.NODE_ENV !== 'production',
    plugins: [ApolloServerPluginDrainHttpServer({ httpServer }), loggingPlugin],
  });
  await apollo.start();

  app.disable('x-powered-by');

  // Covers and writer photos. Before the request logger: a catalogue page loads dozens
  // of images. Missing files fall through to the JSON 404 below.
  app.use(
    UPLOADS_ROUTE,
    express.static(UPLOADS_DIR, { index: false, maxAge: env.NODE_ENV === 'production' ? '7d' : 0 }),
  );

  app.use(requestLogger);

  app.get('/health', async (_req, res) => {
    const database = await sequelize
      .authenticate()
      .then(() => true)
      .catch(() => false);
    res.status(database ? 200 : 503).json({ status: database ? 'ok' : 'degraded', database });
  });

  // Admin image upload (T-11.6, FR-ADM-08); GET requests were answered by the static handler.
  app.use(UPLOADS_ROUTE, uploadRouter());

  app.use(
    '/graphql',
    cors({
      origin:
        env.NODE_ENV === 'production' ? env.CORS_ORIGIN : [...env.CORS_ORIGIN, ...SANDBOX_ORIGINS],
    }),
    express.json({ limit: '1mb' }),
    expressMiddleware(apollo, { context: ({ req, res }) => buildContext(req, res) }),
  );

  app.use((_req, res) => {
    res.status(404).json({ errors: [{ message: 'Not found', extensions: { code: 'NOT_FOUND' } }] });
  });
  app.use(errorHandler);

  return { httpServer, apollo };
}
