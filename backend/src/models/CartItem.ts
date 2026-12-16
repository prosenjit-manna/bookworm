import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `cart_items`: no price stored; the cart always shows the current book price. */
export class CartItem extends Model<InferAttributes<CartItem>, InferCreationAttributes<CartItem>> {
  declare id: CreationOptional<string>;
  declare cartId: string;
  declare bookId: string;
  declare quantity: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    CartItem.init(
      {
        id: uuidPrimaryKey,
        cartId: { type: DataTypes.UUID, allowNull: false },
        bookId: { type: DataTypes.UUID, allowNull: false },
        quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
        ...timestamps,
      },
      {
        sequelize,
        tableName: 'cart_items',
        indexes: [{ unique: true, fields: ['cart_id', 'book_id'] }],
      },
    );
  }
}
