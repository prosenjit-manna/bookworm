'use strict';
const { uuidPk, timestamps, fk, check } = require('../migration-helpers.cjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'addresses',
        {
          id: uuidPk(Sequelize),
          user_id: fk(Sequelize.UUID, 'users', { onDelete: 'CASCADE' }),
          first_name: { type: Sequelize.STRING(100), allowNull: false },
          last_name: { type: Sequelize.STRING(100) },
          email: { type: Sequelize.STRING(255), allowNull: false },
          phone_code: { type: Sequelize.STRING(5), allowNull: false, defaultValue: '+91' },
          phone: { type: Sequelize.STRING(15), allowNull: false },
          line1: { type: Sequelize.STRING(255), allowNull: false },
          line2: { type: Sequelize.STRING(255) },
          city: { type: Sequelize.STRING(100), allowNull: false },
          state: { type: Sequelize.STRING(100), allowNull: false },
          pin: { type: Sequelize.CHAR(6), allowNull: false },
          country: { type: Sequelize.STRING(100), allowNull: false, defaultValue: 'India' },
          is_default: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
          ...timestamps(Sequelize),
        },
        { transaction },
      );
      await check(
        queryInterface,
        'addresses',
        'addresses_pin_six_digits',
        "pin ~ '^[0-9]{6}$'",
        transaction,
      );
      await queryInterface.addIndex('addresses', ['user_id'], { transaction });
      // At most one default address per user ("Use Saved Address").
      await queryInterface.addIndex('addresses', ['user_id'], {
        name: 'addresses_one_default_per_user',
        unique: true,
        where: { is_default: true },
        transaction,
      });
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('addresses');
  },
};
