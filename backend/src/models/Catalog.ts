import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `catalogs`: a set of books shown to the roles linked in catalog_roles. FR-CAT-05 */
export class Catalog extends Model<InferAttributes<Catalog>, InferCreationAttributes<Catalog>> {
  declare id: CreationOptional<string>;
  declare storeId: string;
  declare name: string;
  declare slug: string;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Catalog.init(
      {
        id: uuidPrimaryKey,
        storeId: { type: DataTypes.UUID, allowNull: false },
        name: { type: DataTypes.STRING(150), allowNull: false },
        slug: { type: DataTypes.STRING(150), allowNull: false },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        ...timestamps,
      },
      {
        sequelize,
        tableName: 'catalogs',
        indexes: [{ unique: true, fields: ['store_id', 'slug'] }],
      },
    );
  }
}
