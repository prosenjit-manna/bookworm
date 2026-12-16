import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `authors`: "About the writer" and My Writers. */
export class Author extends Model<InferAttributes<Author>, InferCreationAttributes<Author>> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare slug: string;
  declare bio: CreationOptional<string | null>;
  declare photoUrl: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Author.init(
      {
        id: uuidPrimaryKey,
        name: { type: DataTypes.STRING(150), allowNull: false },
        slug: { type: DataTypes.STRING(150), allowNull: false, unique: true },
        bio: DataTypes.TEXT,
        photoUrl: DataTypes.STRING(500),
        ...timestamps,
      },
      { sequelize, tableName: 'authors' },
    );
  }
}
