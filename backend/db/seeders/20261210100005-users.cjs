'use strict';
const bcrypt = require('bcryptjs');
const { seed, randomUUID, stamps, idMap, ref } = require('../seed-helpers.cjs');

/**
 * Users (DEV ONLY passwords, hashed here with bcrypt, NFR-06), their wallets
 * and saved addresses. Gift points are added by the orders seeder.
 * Passwords are not in the seed file: each user's passwordEnv names the .env
 * variable that holds it (SEED_ADMIN_PASSWORD, SEED_CUSTOMER_PASSWORD).
 */

/** The seed user's password, read from the .env variable named by passwordEnv. */
function seedPassword(user) {
  const value = process.env[user.passwordEnv];
  if (!value) {
    throw new Error(
      `${user.passwordEnv} is not set (password for ${user.email}). Copy .env.example to .env and fill it in.`,
    );
  }
  return value;
}

module.exports = {
  async up(queryInterface) {
    const rounds = Number(process.env.BCRYPT_ROUNDS || 10);
    await queryInterface.sequelize.transaction(async (transaction) => {
      const roles = await idMap(queryInterface, 'roles', 'code', transaction);
      const users = await Promise.all(
        seed.users.map(async (u) => ({
          id: randomUUID(),
          role_id: ref(roles, u.role, 'role'),
          email: u.email.toLowerCase(),
          password_hash: await bcrypt.hash(seedPassword(u), rounds),
          first_name: u.firstName,
          last_name: u.lastName,
          phone_code: u.phoneCode,
          phone: u.phone,
          ...stamps(),
        })),
      );
      await queryInterface.bulkInsert('users', users, { transaction });
      const userIds = new Map(users.map((u) => [u.email, u.id]));

      await queryInterface.bulkInsert(
        'wallets',
        seed.wallets.map((w) => ({
          id: randomUUID(),
          user_id: ref(userIds, w.user, 'user'),
          points_balance: 0,
          balance: w.balance,
          ...stamps(),
        })),
        { transaction },
      );
      await queryInterface.bulkInsert(
        'addresses',
        seed.addresses.map((a) => ({
          id: randomUUID(),
          user_id: ref(userIds, a.user, 'user'),
          first_name: a.firstName,
          last_name: a.lastName,
          email: a.email,
          phone_code: a.phoneCode,
          phone: a.phone,
          line1: a.line1,
          line2: a.line2,
          city: a.city,
          state: a.state,
          pin: a.pin,
          country: a.country,
          is_default: a.isDefault,
          ...stamps(),
        })),
        { transaction },
      );
    });
  },
  async down(queryInterface) {
    // Wallets, addresses, reviews, wishlist and carts go with the user (ON DELETE CASCADE).
    await queryInterface.bulkDelete('users', {
      email: seed.users.map((u) => u.email.toLowerCase()),
    });
  },
};
