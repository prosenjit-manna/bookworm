// The logged-in user's wishlist from the API (`wishlist` query and mutations).
// FR-WSH-01..03, FR-PDP-06, BR-04

import { useApolloClient, useQuery } from '@apollo/client/react';
import { useMemo, type ReactNode } from 'react';
import { toBook } from '../graphql/operations/catalog';
import {
  ADD_TO_WISHLIST_MUTATION,
  MOVE_WISHLIST_TO_CART_MUTATION,
  REMOVE_FROM_WISHLIST_MUTATION,
  WISHLIST_QUERY,
  wishlistRefetch,
} from '../graphql/operations/wishlist';
import { useAuth } from '../hooks/useAuth';
import { apiErrorMessage } from '../utils/apiError';
import { WishlistContext, type WishlistState } from './WishlistContext';

interface WishlistProviderProps {
  children: ReactNode;
}

export function WishlistProvider({ children }: Readonly<WishlistProviderProps>) {
  const { status } = useAuth();
  const loggedIn = status === 'authenticated';
  const client = useApolloClient();
  const { data, loading, error, refetch } = useQuery(WISHLIST_QUERY, { skip: !loggedIn });

  const value = useMemo<WishlistState>(() => {
    const books = loggedIn ? (data?.wishlist.map((i) => toBook(i.book)) ?? []) : [];
    const ids = new Set(books.map((b) => b.id));

    const attempt = async (call: () => Promise<unknown>) => {
      try {
        await call();
        return null;
      } catch (e) {
        return apiErrorMessage(e, 'Your wishlist could not be updated.');
      }
    };
    const run = (
      mutation:
        | typeof ADD_TO_WISHLIST_MUTATION
        | typeof REMOVE_FROM_WISHLIST_MUTATION
        | typeof MOVE_WISHLIST_TO_CART_MUTATION,
      bookId: string,
    ) =>
      attempt(() =>
        client.mutate({
          mutation,
          variables: { bookId },
          refetchQueries: wishlistRefetch,
          awaitRefetchQueries: true,
        }),
      );

    return {
      books,
      loading: loggedIn && loading && !data,
      error,
      refetch: () => void refetch(),
      has: (bookId) => ids.has(bookId),
      add: (bookId) => run(ADD_TO_WISHLIST_MUTATION, bookId),
      remove: (bookId) => run(REMOVE_FROM_WISHLIST_MUTATION, bookId),
      moveToCart: (bookId) => run(MOVE_WISHLIST_TO_CART_MUTATION, bookId),
    };
  }, [loggedIn, data, loading, error, refetch, client]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}
