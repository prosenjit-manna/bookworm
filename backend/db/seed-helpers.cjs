// Shared helpers for the seeders. Kept outside db/seeders so sequelize-cli
// does not run this file as a seeder.
const { randomUUID } = require('node:crypto');
const path = require('node:path');

/** The seed data from T-1.5 (rows reference each other by slug, code or e-mail). */
const seed = require(path.resolve(__dirname, '..', '..', 'shared', 'seed', 'seed-data.json'));

/** Store settings (cancel window, delivery days) used to build realistic orders. */
const storeConfig = require(path.resolve(__dirname, '..', 'src', 'config', 'store.config.json'));

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** created_at / updated_at for a new row. */
const stamps = (date = new Date()) => ({ created_at: date, updated_at: date });

/** 'YYYY-MM-DD' for DATEONLY columns. */
const dateOnly = (date) => date.toISOString().slice(0, 10);

/** Map of key → id for a table, e.g. idMap(qi, 'books', 'slug'). */
async function idMap(queryInterface, table, keyColumn, transaction) {
  const [rows] = await queryInterface.sequelize.query(
    `SELECT id, "${keyColumn}" AS key FROM "${table}"`,
    {
      transaction,
    },
  );
  return new Map(rows.map((row) => [row.key, row.id]));
}

/** Looks up a reference and fails loudly when the seed data points at something missing. */
function ref(map, key, what) {
  const id = map.get(key);
  if (id === undefined) throw new Error(`Seed data refers to unknown ${what} "${key}"`);
  return id;
}

module.exports = { seed, storeConfig, randomUUID, DAY_MS, HOUR_MS, stamps, dateOnly, idMap, ref };
