import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `categories`: genre tree (Non-Fiction → Self Help) for the sidebar and breadcrumb. */
export class Category extends Model<InferAttributes<Category>, InferCreationAttributes<Category>> {
  declare id: CreationOptional<string>;
  declare parentId: CreationOptional<string | null>;
  declare name: string;
  declare slug: string;
  declare sortOrder: CreationOptional<number>;
  declare showInSidebar: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Category.init(
      {
        id: uuidPrimaryKey,
        parentId: DataTypes.UUID,
        name: { type: DataTypes.STRING(100), allowNull: false },
        slug: { type: DataTypes.STRING(100), allowNull: false, unique: true },
        sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        showInSidebar: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        ...timestamps,
      },
      { sequelize, tableName: 'categories' },
    );
  }
}
