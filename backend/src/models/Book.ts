import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { money, timestamps, uuidPrimaryKey } from './common.js';

/**
 * `books`: one row per sellable format (a paperback and an eBook are two rows).
 * The delivery date is not stored: it is today + delivery.estimateDays from config (BR-02).
 */
export class Book extends Model<InferAttributes<Book>, InferCreationAttributes<Book>> {
  declare id: CreationOptional<string>;
  declare title: string;
  declare slug: string;
  declare shortDescription: string;
  declare description: CreationOptional<string | null>;
  declare isbn: CreationOptional<string | null>;
  declare authorId: string;
  declare publisherId: CreationOptional<string | null>;
  declare formatId: number;
  declare languageId: number;
  declare primaryCategoryId: CreationOptional<string | null>;
  declare price: string;
  declare stockQty: CreationOptional<number>;
  declare coverFrontUrl: string;
  declare coverBackUrl: CreationOptional<string | null>;
  /** DATEONLY: 'YYYY-MM-DD'. */
  declare publishedAt: CreationOptional<string | null>;
  declare copiesSold: CreationOptional<number>;
  declare ratingAvg: CreationOptional<string>;
  declare ratingCount: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Book.init(
      {
        id: uuidPrimaryKey,
        title: { type: DataTypes.STRING(255), allowNull: false },
        slug: { type: DataTypes.STRING(255), allowNull: false, unique: true },
        shortDescription: { type: DataTypes.STRING(300), allowNull: false },
        description: DataTypes.TEXT,
        isbn: { type: DataTypes.STRING(17), unique: true },
        authorId: { type: DataTypes.UUID, allowNull: false },
        publisherId: DataTypes.UUID,
        formatId: { type: DataTypes.INTEGER, allowNull: false },
        languageId: { type: DataTypes.INTEGER, allowNull: false },
        primaryCategoryId: DataTypes.UUID,
        price: { type: money, allowNull: false, validate: { min: 0.01 } },
        stockQty: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 0,
          validate: { min: 0 },
        },
        coverFrontUrl: { type: DataTypes.STRING(500), allowNull: false },
        coverBackUrl: DataTypes.STRING(500),
        publishedAt: DataTypes.DATEONLY,
        copiesSold: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        ratingAvg: { type: DataTypes.DECIMAL(2, 1), allowNull: false, defaultValue: '0.0' },
        ratingCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        ...timestamps,
      },
      { sequelize, tableName: 'books' },
    );
  }
}
