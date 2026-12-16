import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps } from './common.js';

/** `book_categories`: genre tags on a book (join table). */
export class BookCategory extends Model<
  InferAttributes<BookCategory>,
  InferCreationAttributes<BookCategory>
> {
  declare bookId: string;
  declare categoryId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    BookCategory.init(
      {
        bookId: { type: DataTypes.UUID, primaryKey: true },
        categoryId: { type: DataTypes.UUID, primaryKey: true },
        ...timestamps,
      },
      { sequelize, tableName: 'book_categories' },
    );
  }
}
