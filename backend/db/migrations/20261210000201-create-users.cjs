'use strict';
const { uuidPk, timestamps, fk, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'users',
        {
          id: uuidPk(Sequelize),
          role_id: fk(Sequelize.INTEGER, 'roles', { onDelete: 'RESTRICT' }),
          email: { type: Sequelize.STRING(255), allowNull: false, unique: true },
          password_hash: { type: Sequelize.STRING(255), allowNull: false },
          first_name: { type: Sequelize.STRING(100), allowNull: false },
          last_name: { type: Sequelize.STRING(100) },
          phone_code: { type: Sequelize.STRING(5), defaultValue: '+91' },
          phone: { type: Sequelize.STRING(15) },
          avatar_url: { type: Sequelize.STRING(500) },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          last_login_at: { type: Sequelize.DATE },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await queryInterface.addIndex('users', ['role_id'], { transaction });
      await check(
        queryInterface,
        'users',
        'users_email_lower',
        'email = lower(email)',
        transaction,
      );
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('users');
  },
};
