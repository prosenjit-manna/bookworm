import { useMutation } from '@apollo/client/react';
import { CART_QUERY } from '../graphql/operations/cart';
import { evictOrderLists, PAY_ORDER_MUTATION } from '../graphql/operations/orders';

/**
 * `payOrder` with the cache refreshed afterwards: a paid order changes the order lists,
 * gift points and the cart (bought books are removed). FR-PAY-04, T-5.21
 */
export function usePayOrder() {
  return useMutation(PAY_ORDER_MUTATION, {
    update: evictOrderLists,
    refetchQueries: [CART_QUERY],
    awaitRefetchQueries: true,
  });
}
