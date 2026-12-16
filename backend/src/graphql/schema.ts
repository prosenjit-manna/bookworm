// Builds the executable schema from schema.graphql (T-1.3, T-4.6):
// resolvers + @auth enforcement + lower-case enum values + NOT_IMPLEMENTED stubs.

import { readFileSync } from 'node:fs';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { getDirective, MapperKind, mapSchema } from '@graphql-tools/utils';
import { defaultFieldResolver, GraphQLEnumType, type GraphQLSchema } from 'graphql';
import { resolvers } from '../resolvers/index.js';
import type { GraphQLContext, RoleCode } from './context.js';
import { appError } from './errors.js';
import { requireRole } from './guards.js';

// Same relative path from src/graphql (tsx) and dist/graphql (build).
const SCHEMA_FILE = new URL('../../src/graphql/schema.graphql', import.meta.url);
export const typeDefs = readFileSync(SCHEMA_FILE, 'utf8');

/**
 * @auth(requires: Role): guests get UNAUTHENTICATED; logged-in users without the
 * role get FORBIDDEN. Admins can also use CUSTOMER fields. FR-MEM-05, BR-04
 */
function authDirective(schema: GraphQLSchema) {
  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => {
      const auth = getDirective(schema, field, 'auth')?.[0];
      if (!auth) return field;
      const requires = String(auth.requires ?? 'CUSTOMER').toLowerCase() as RoleCode;
      const resolve = field.resolve ?? defaultFieldResolver;
      return {
        ...field,
        resolve(source, args, ctx: GraphQLContext, info) {
          requireRole(ctx, requires);
          return resolve(source, args, ctx, info);
        },
      };
    },
  });
}

/** GraphQL enum values are UPPER_CASE; the database and code use lower_case. */
function lowerCaseEnums(schema: GraphQLSchema) {
  return mapSchema(schema, {
    [MapperKind.ENUM_TYPE]: (type) => {
      const config = type.toConfig();
      for (const [name, value] of Object.entries(config.values)) {
        value.value = name.toLowerCase();
      }
      return new GraphQLEnumType(config);
    },
  });
}

/** Root fields without a resolver yet answer NOT_IMPLEMENTED instead of null. */
function stubMissingRootFields(schema: GraphQLSchema) {
  return mapSchema(schema, {
    [MapperKind.ROOT_FIELD]: (field, fieldName, typeName) =>
      field.resolve
        ? field
        : {
            ...field,
            resolve: () => {
              throw appError('NOT_IMPLEMENTED', `${typeName}.${fieldName} is not available yet.`);
            },
          },
  });
}

export function buildSchema() {
  const base = makeExecutableSchema({ typeDefs, resolvers });
  // Order matters: stubs first, so @auth still runs before a stub (guests see UNAUTHENTICATED).
  return lowerCaseEnums(authDirective(stubMissingRootFields(base)));
}
