import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { serialPrimaryKey, timestamps } from './common.js';

/** `roles`: guest, customer, admin. FR-MEM-05 */
export class Role extends Model<InferAttributes<Role>, InferCreationAttributes<Role>> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare name: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Role.init(
      {
        id: serialPrimaryKey,
        code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
        name: { type: DataTypes.STRING(50), allowNull: false },
        ...timestamps,
      },
      { sequelize, tableName: 'roles' },
    );
  }
}
