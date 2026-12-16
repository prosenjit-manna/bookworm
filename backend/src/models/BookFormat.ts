import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { serialPrimaryKey, timestamps } from './common.js';

/** `book_formats`: paperback, hardcover, ebook. eBooks need no shipment. */
export class BookFormat extends Model<
  InferAttributes<BookFormat>,
  InferCreationAttributes<BookFormat>
> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare name: string;
  declare isDigital: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    BookFormat.init(
      {
        id: serialPrimaryKey,
        code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
        name: { type: DataTypes.STRING(50), allowNull: false },
        isDigital: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        ...timestamps,
      },
      { sequelize, tableName: 'book_formats' },
    );
  }
}
