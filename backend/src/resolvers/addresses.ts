// Saved addresses (T-5.11, FR-CHK-01, FR-CHK-02). Default-address rules: services/addressService.ts.
// Every field is @auth in the schema; a user only ever sees and changes their own addresses.

import type { GraphQLContext } from '../graphql/context.js';
import { requireUser } from '../graphql/guards.js';
import {
  addressIdArgs,
  createAddressArgs,
  updateAddressArgs,
  validate,
} from '../graphql/validation.js';
import {
  createAddress,
  deleteAddress,
  listAddresses,
  setDefaultAddress,
  updateAddress,
} from '../services/addressService.js';

export const addressResolvers = {
  Query: {
    addresses: (_: unknown, __: unknown, ctx: GraphQLContext) => listAddresses(requireUser(ctx).id),
  },
  Mutation: {
    createAddress: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { input } = validate(createAddressArgs, args);
      return createAddress(requireUser(ctx).id, input);
    },
    updateAddress: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { id, input } = validate(updateAddressArgs, args);
      return updateAddress(requireUser(ctx).id, id, input);
    },
    deleteAddress: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { id } = validate(addressIdArgs, args);
      return deleteAddress(requireUser(ctx).id, id);
    },
    setDefaultAddress: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { id } = validate(addressIdArgs, args);
      return setDefaultAddress(requireUser(ctx).id, id);
    },
  },
};
