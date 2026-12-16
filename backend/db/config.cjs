// Database settings for sequelize-cli (db:migrate, db:seed). Same variables as the
// server (src/config/env.ts): real environment first, then the repo-root .env.
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

const rootEnvFile = path.resolve(__dirname, '..', '..', '.env');
if (existsSync(rootEnvFile)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(rootEnvFile, 'utf8')))) {
    process.env[key] ??= value;
  }
}

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env and fill it in.`);
  return value;
};

const connection = {
  dialect: 'postgres',
  host: process.env.POSTGRES_HOST || 'localhost',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: required('POSTGRES_DB'),
  username: required('POSTGRES_USER'),
  password: required('POSTGRES_PASSWORD'),
  // Track applied migrations and seeders in the database.
  migrationStorageTableName: 'sequelize_meta',
  seederStorage: 'sequelize',
  seederStorageTableName: 'sequelize_data',
  logging: false,
};

module.exports = {
  development: connection,
  test: connection,
  production: connection,
};
