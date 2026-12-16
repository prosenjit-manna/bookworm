import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps } from './common.js';

/** `catalog_roles`: which roles may see a catalog (entitlement, FR-CAT-05). */
export class CatalogRole extends Model<
  InferAttributes<CatalogRole>,
  InferCreationAttributes<CatalogRole>
> {
  declare catalogId: string;
  declare roleId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    CatalogRole.init(
      {
        catalogId: { type: DataTypes.UUID, primaryKey: true },
        roleId: { type: DataTypes.INTEGER, primaryKey: true },
        ...timestamps,
      },
      { sequelize, tableName: 'catalog_roles' },
    );
  }
}
