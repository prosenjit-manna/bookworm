import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `publishers`: brands ("Published by ABC Publishers"). */
export class Publisher extends Model<
  InferAttributes<Publisher>,
  InferCreationAttributes<Publisher>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare slug: string;
  declare website: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Publisher.init(
      {
        id: uuidPrimaryKey,
        name: { type: DataTypes.STRING(150), allowNull: false, unique: true },
        slug: { type: DataTypes.STRING(150), allowNull: false, unique: true },
        website: DataTypes.STRING(255),
        ...timestamps,
      },
      { sequelize, tableName: 'publishers' },
    );
  }
}
