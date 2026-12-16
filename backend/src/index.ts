// Book Worm API entry point: check config and database, then serve GraphQL.

import { createApp } from './app.js';
import { env } from './config/env.js';
import { storeConfig } from './config/storeConfig.js';
import { connectDatabase, databaseLabel, sequelize } from './db/sequelize.js';
import { initModels } from './models/index.js';
import { logger } from './utils/logger.js';

async function main() {
  // Importing storeConfig validates store.config.json (exits on errors). T-4.9
  logger.info('Store config loaded', {
    taxPercent: storeConfig.tax.ratePercent,
    cancelWindowHours: storeConfig.order.cancelWindowHours,
  });

  await connectDatabase();
  logger.info(`Database connected: ${databaseLabel}`);
  initModels(sequelize);

  const { httpServer, apollo } = await createApp();
  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', (error: NodeJS.ErrnoException) =>
      reject(
        error.code === 'EADDRINUSE'
          ? new Error(
              `Port ${env.BACKEND_PORT} is already in use. Stop the other server or set BACKEND_PORT.`,
            )
          : error,
      ),
    );
    httpServer.listen(env.BACKEND_PORT, resolve);
  });
  logger.info(
    `Book Worm API ready at http://localhost:${env.BACKEND_PORT}/graphql (${env.NODE_ENV})`,
  );

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    await apollo.stop(); // drains the HTTP server
    await sequelize.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
