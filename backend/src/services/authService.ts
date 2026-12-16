// Accounts and sessions (T-5.1): register, login, JWT. FR-MEM-01..04, NFR-06
// Passwords are bcrypt hashes; the token is a stateless HS256 JWT, so logout means
// the client discards it.

import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { UniqueConstraintError } from 'sequelize';
import { env } from '../config/env.js';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import { loginInput, registerInput, validate } from '../graphql/validation.js';
import { models } from '../models/index.js';
import type { User } from '../models/User.js';

const INVALID_LOGIN = 'Invalid e-mail or password.';
const EMAIL_TAKEN = 'An account with this e-mail already exists.';

/** Compared against when the e-mail is unknown, so both cases take about the same time. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', env.BCRYPT_ROUNDS);

export interface AuthPayload {
  token: string;
  expiresAt: Date;
  user: User;
}

function requireEmailPassword() {
  if (!storeConfig.auth.methods.includes('email_password')) {
    throw appError('FEATURE_DISABLED', 'E-mail and password sign-in is turned off.');
  }
}

/** Signs a JWT for the user: `sub` = user id. The role is re-read from the database on every request. */
function issueToken(user: User): Omit<AuthPayload, 'user'> {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, options);
  const { exp } = jwt.decode(token) as { exp: number };
  return { token, expiresAt: new Date(exp * 1000) };
}

/** The user with role loaded, as the API returns it (no password hash). */
function loadUser(id: string) {
  return models.User.findByPk(id, { include: [{ association: 'role' }], rejectOnEmpty: true });
}

/** Creates a customer account with an empty wallet, then logs in. FR-MEM-01, Q-05 */
export async function register(rawInput: unknown): Promise<AuthPayload> {
  requireEmailPassword();
  if (!storeConfig.auth.allowRegistration) {
    throw appError('FEATURE_DISABLED', 'Registration is turned off.');
  }
  const input = validate(registerInput, rawInput);

  if (await models.User.count({ where: { email: input.email } })) {
    throw appError('BAD_USER_INPUT', EMAIL_TAKEN, { fieldErrors: { email: EMAIL_TAKEN } });
  }
  const role = await models.Role.findOne({ where: { code: 'customer' }, rejectOnEmpty: true });
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);

  let userId: string;
  try {
    userId = await sequelize.transaction(async (transaction) => {
      const user = await models.User.create(
        {
          roleId: role.id,
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName || null,
          phoneCode: input.phoneCode || storeConfig.defaultPhoneCode,
          phone: input.phone || null,
          lastLoginAt: new Date(),
        },
        { transaction },
      );
      await models.Wallet.create({ userId: user.id }, { transaction });
      return user.id;
    });
  } catch (error) {
    // Two sign-ups with the same e-mail at the same moment: the unique index decides.
    if (error instanceof UniqueConstraintError) {
      throw appError('BAD_USER_INPUT', EMAIL_TAKEN, { fieldErrors: { email: EMAIL_TAKEN } });
    }
    throw error;
  }
  const user = await loadUser(userId);
  return { ...issueToken(user), user };
}

/** Checks e-mail and password. Wrong e-mail, wrong password and disabled accounts get the same answer. FR-MEM-02 */
export async function login(rawInput: unknown): Promise<AuthPayload> {
  requireEmailPassword();
  const input = validate(loginInput, rawInput);
  const found = await models.User.scope('withPassword').findOne({ where: { email: input.email } });

  const matches = await bcrypt.compare(input.password, found?.passwordHash ?? DUMMY_HASH);
  if (!found || !matches || !found.isActive) {
    throw appError('BAD_USER_INPUT', INVALID_LOGIN);
  }
  await found.update({ lastLoginAt: new Date() });
  const user = await loadUser(found.id);
  return { ...issueToken(user), user };
}
