import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `stores`: the shop itself ("Book Worm"). */
export class Store extends Model<InferAttributes<Store>, InferCreationAttributes<Store>> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare slug: string;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Store.init(
      {
        id: uuidPrimaryKey,
        name: { type: DataTypes.STRING(150), allowNull: false },
        slug: { type: DataTypes.STRING(150), allowNull: false, unique: true },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        ...timestamps,
      },
      { sequelize, tableName: 'stores' },
    );
  }
}
