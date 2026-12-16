// The single Sequelize instance, configured from env (T-4.3).
// Tables are created by the migrations in backend/db/migrations, never by sync().

import { Sequelize } from 'sequelize';
import { env } from '../config/env.js';

export const sequelize = new Sequelize({
  dialect: 'postgres',
  host: env.POSTGRES_HOST,
  port: env.POSTGRES_PORT,
  database: env.POSTGRES_DB,
  username: env.POSTGRES_USER,
  password: env.POSTGRES_PASSWORD,
  logging: env.DB_LOG_SQL ? (sql) => console.debug(sql) : false,
  define: { underscored: true },
  pool: { max: 10, min: 0, idle: 10_000 },
});

/** Where the server connects, without the password (for logs). */
export const databaseLabel = `${env.POSTGRES_USER}@${env.POSTGRES_HOST}:${env.POSTGRES_PORT}/${env.POSTGRES_DB}`;

/** Fails fast with a readable message when the database is unreachable. */
export async function connectDatabase() {
  try {
    await sequelize.authenticate();
  } catch (error) {
    // Sequelize leaves the message empty for some errors (e.g. ECONNREFUSED); use the driver code.
    const parent = (error as { parent?: { code?: string; message?: string } }).parent;
    const reason =
      (error instanceof Error && error.message) || parent?.code || parent?.message || String(error);
    throw new Error(
      `Cannot connect to PostgreSQL at ${databaseLabel}: ${reason}\n` +
        'Start it with `docker compose up -d db` and check the POSTGRES_* values in .env.',
      { cause: error },
    );
  }
}
