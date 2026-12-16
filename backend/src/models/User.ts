import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `users`: registered members only; guests are not stored (BR-04). */
export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<string>;
  declare roleId: number;
  declare email: string;
  declare passwordHash: string;
  declare firstName: string;
  declare lastName: CreationOptional<string | null>;
  declare phoneCode: CreationOptional<string | null>;
  declare phone: CreationOptional<string | null>;
  declare avatarUrl: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare lastLoginAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    User.init(
      {
        id: uuidPrimaryKey,
        roleId: { type: DataTypes.INTEGER, allowNull: false },
        email: {
          type: DataTypes.STRING(255),
          allowNull: false,
          unique: true,
          validate: { isEmail: true },
          // Stored lower-case so look-ups are case-insensitive.
          set(value: string) {
            this.setDataValue('email', value.trim().toLowerCase());
          },
        },
        passwordHash: { type: DataTypes.STRING(255), allowNull: false },
        firstName: { type: DataTypes.STRING(100), allowNull: false },
        lastName: DataTypes.STRING(100),
        phoneCode: { type: DataTypes.STRING(5), defaultValue: '+91' },
        phone: DataTypes.STRING(15),
        avatarUrl: DataTypes.STRING(500),
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        lastLoginAt: DataTypes.DATE,
        ...timestamps,
      },
      {
        sequelize,
        tableName: 'users',
        // Never send the hash anywhere by accident.
        defaultScope: { attributes: { exclude: ['passwordHash'] } },
        scopes: { withPassword: { attributes: { include: ['passwordHash'] } } },
      },
    );
  }
}
