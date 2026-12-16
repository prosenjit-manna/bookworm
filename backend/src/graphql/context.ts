// Per-request GraphQL context: the logged-in user (from the JWT), the models,
// a request id for logs, and a small per-request cache (T-4.6).

import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { models, type Models } from '../models/index.js';
import type { User } from '../models/User.js';
import { logger } from '../utils/logger.js';

export type RoleCode = 'guest' | 'customer' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  role: Exclude<RoleCode, 'guest'>;
  record: User;
}

export interface GraphQLContext {
  requestId: string;
  user: AuthUser | null;
  /** Role used for catalogue visibility (FR-CAT-05): `guest` when not logged in. */
  roleCode: RoleCode;
  models: Models;
  /** Per-request memo, e.g. to load all categories once (avoids N+1 queries). */
  cache: Map<string, Promise<unknown>>;
  /** Filled by the logging plugin; written to the request log line. */
  logFields: Record<string, unknown>;
}

interface TokenPayload {
  sub: string;
}

/**
 * Reads `Authorization: Bearer <jwt>`. A missing, bad or expired token means guest.
 * Also used by the REST upload route (POST /uploads, T-11.6).
 */
export async function userFromRequest(req: Request): Promise<AuthUser | null> {
  const header = req.headers.authorization ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return null;
  try {
    const payload = jwt.verify(match[1], env.JWT_SECRET, { algorithms: ['HS256'] }) as TokenPayload;
    const user = await models.User.findByPk(payload.sub, { include: [{ association: 'role' }] });
    if (!user?.isActive) return null;
    const role = (user.get('role') as { code: RoleCode } | undefined)?.code;
    if (role !== 'customer' && role !== 'admin') return null;
    return { id: user.id, email: user.email, role, record: user };
  } catch (error) {
    logger.debug('Ignoring invalid token', { reason: (error as Error).message });
    return null;
  }
}

export async function buildContext(req: Request, res: Response): Promise<GraphQLContext> {
  const user = await userFromRequest(req);
  const logFields: Record<string, unknown> = { user: user?.id };
  res.locals.logFields = logFields;
  return {
    requestId: String(res.locals.requestId ?? ''),
    user,
    roleCode: user?.role ?? 'guest',
    models,
    cache: new Map(),
    logFields,
  };
}

/** Memoises an async value for the rest of the request. */
export function cached<T>(ctx: GraphQLContext, key: string, load: () => Promise<T>): Promise<T> {
  let value = ctx.cache.get(key) as Promise<T> | undefined;
  if (!value) {
    value = load();
    ctx.cache.set(key, value);
  }
  return value;
}
