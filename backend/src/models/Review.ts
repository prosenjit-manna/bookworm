import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `reviews`: one per user per book, 1–5 stars. Text length comes from config (BR-06). */
export class Review extends Model<InferAttributes<Review>, InferCreationAttributes<Review>> {
  declare id: CreationOptional<string>;
  declare bookId: string;
  declare userId: string;
  declare rating: number;
  declare comment: CreationOptional<string | null>;
  /** Hidden by an admin (T-11.16): not on the product page, not in the book's rating. */
  declare isHidden: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Review.init(
      {
        id: uuidPrimaryKey,
        bookId: { type: DataTypes.UUID, allowNull: false },
        userId: { type: DataTypes.UUID, allowNull: false },
        rating: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 1, max: 5 } },
        comment: DataTypes.STRING(500),
        isHidden: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        ...timestamps,
      },
      {
        sequelize,
        tableName: 'reviews',
        indexes: [{ unique: true, fields: ['book_id', 'user_id'] }],
      },
    );
  }
}
