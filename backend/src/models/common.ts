// Column helpers shared by every model. Conventions: docs/data-model.md §1.

import { DataTypes } from 'sequelize';

/** UUID primary key (business tables). The database default is gen_random_uuid(). */
export const uuidPrimaryKey = {
  type: DataTypes.UUID,
  defaultValue: DataTypes.UUIDV4,
  primaryKey: true,
};

/** SERIAL primary key (small lookup tables: roles, book_formats, languages). */
export const serialPrimaryKey = {
  type: DataTypes.INTEGER,
  autoIncrement: true,
  primaryKey: true,
};

/** created_at / updated_at. Declared so TypeScript knows them; Sequelize fills them in. */
export const timestamps = {
  createdAt: { type: DataTypes.DATE, allowNull: false },
  updatedAt: { type: DataTypes.DATE, allowNull: false },
};

/** Money in INR: NUMERIC(10,2). Sequelize returns DECIMAL as a string; convert in services. */
export const money = DataTypes.DECIMAL(10, 2);
