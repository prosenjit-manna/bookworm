import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps } from './common.js';

/** `catalog_books`: which books are in which catalog (join table). */
export class CatalogBook extends Model<
  InferAttributes<CatalogBook>,
  InferCreationAttributes<CatalogBook>
> {
  declare catalogId: string;
  declare bookId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    CatalogBook.init(
      {
        catalogId: { type: DataTypes.UUID, primaryKey: true },
        bookId: { type: DataTypes.UUID, primaryKey: true },
        ...timestamps,
      },
      { sequelize, tableName: 'catalog_books' },
    );
  }
}
