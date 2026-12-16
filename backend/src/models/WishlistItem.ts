import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `wishlist_items`: one row per saved book. FR-WSH-01 */
export class WishlistItem extends Model<
  InferAttributes<WishlistItem>,
  InferCreationAttributes<WishlistItem>
> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare bookId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    WishlistItem.init(
      {
        id: uuidPrimaryKey,
        userId: { type: DataTypes.UUID, allowNull: false },
        bookId: { type: DataTypes.UUID, allowNull: false },
        ...timestamps,
      },
      {
        sequelize,
        tableName: 'wishlist_items',
        indexes: [{ unique: true, fields: ['user_id', 'book_id'] }],
      },
    );
  }
}
