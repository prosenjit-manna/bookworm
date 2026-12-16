import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { money, timestamps, uuidPrimaryKey } from './common.js';

/** `order_items`: book details copied at purchase; book_id may become null later. */
export class OrderItem extends Model<
  InferAttributes<OrderItem>,
  InferCreationAttributes<OrderItem>
> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare bookId: string | null;
  declare title: string;
  declare authorName: string;
  declare formatName: string;
  declare coverUrl: CreationOptional<string | null>;
  declare unitPrice: string;
  declare quantity: number;
  declare lineTotal: string;
  /** DATEONLY: 'YYYY-MM-DD'. */
  declare estimatedDeliveryDate: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    OrderItem.init(
      {
        id: uuidPrimaryKey,
        orderId: { type: DataTypes.UUID, allowNull: false },
        bookId: DataTypes.UUID,
        title: { type: DataTypes.STRING(255), allowNull: false },
        authorName: { type: DataTypes.STRING(150), allowNull: false },
        formatName: { type: DataTypes.STRING(50), allowNull: false },
        coverUrl: DataTypes.STRING(500),
        unitPrice: { type: money, allowNull: false },
        quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
        lineTotal: { type: money, allowNull: false },
        estimatedDeliveryDate: DataTypes.DATEONLY,
        ...timestamps,
      },
      { sequelize, tableName: 'order_items' },
    );
  }
}
