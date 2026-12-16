import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';
import {
  SHIPMENT_DIRECTIONS,
  SHIPMENT_STATUSES,
  type ShipmentDirection,
  type ShipmentStatus,
} from './enums.js';

/** `shipments`: forward and (P2) return shipments. eBook-only orders get none. */
export class Shipment extends Model<InferAttributes<Shipment>, InferCreationAttributes<Shipment>> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare direction: CreationOptional<ShipmentDirection>;
  declare status: CreationOptional<ShipmentStatus>;
  declare carrier: CreationOptional<string | null>;
  declare trackingNumber: CreationOptional<string | null>;
  /** DATEONLY: 'YYYY-MM-DD'. */
  declare estimatedDeliveryDate: CreationOptional<string | null>;
  declare packedAt: CreationOptional<Date | null>;
  declare shippedAt: CreationOptional<Date | null>;
  declare outForDeliveryAt: CreationOptional<Date | null>;
  declare deliveredAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Shipment.init(
      {
        id: uuidPrimaryKey,
        orderId: { type: DataTypes.UUID, allowNull: false },
        direction: {
          type: DataTypes.ENUM(...SHIPMENT_DIRECTIONS),
          allowNull: false,
          defaultValue: 'forward',
        },
        status: {
          type: DataTypes.ENUM(...SHIPMENT_STATUSES),
          allowNull: false,
          defaultValue: 'pending',
        },
        carrier: DataTypes.STRING(100),
        trackingNumber: DataTypes.STRING(100),
        estimatedDeliveryDate: DataTypes.DATEONLY,
        packedAt: DataTypes.DATE,
        shippedAt: DataTypes.DATE,
        outForDeliveryAt: DataTypes.DATE,
        deliveredAt: DataTypes.DATE,
        ...timestamps,
      },
      { sequelize, tableName: 'shipments' },
    );
  }
}
