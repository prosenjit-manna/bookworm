// Cart state. Logged in: the server cart (`cart` query and mutations), priced by the API.
// Guest: lines kept in localStorage, merged into the server cart after login
// (`mergeGuestCart`). FR-CRT-01..04, FR-CHK-03, FR-ORD-08, FR-ORD-09, BR-04

import { useApolloClient, useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ADD_TO_CART_MUTATION,
  APPLY_COUPON_MUTATION,
  BOOK_BY_ID_QUERY,
  CART_QUERY,
  MERGE_GUEST_CART_MUTATION,
  REMOVE_CART_ITEM_MUTATION,
  REMOVE_COUPON_MUTATION,
  SET_POINTS_MUTATION,
  toCartLines,
  toPriceSummary,
  UPDATE_CART_ITEM_MUTATION,
  WALLET_QUERY,
} from '../graphql/operations/cart';
import { toBook } from '../graphql/operations/catalog';
import { useAuth } from '../hooks/useAuth';
import { useStoreConfig } from '../hooks/useStoreConfig';
import type { Book, CartLine } from '../types';
import { apiErrorCode, apiErrorDetail, apiErrorMessage } from '../utils/apiError';
import { estimateGuestPricing } from '../utils/pricing';
import { CartContext, type CartState } from './CartContext';

const GUEST_CART_KEY = 'bookworm.guestCart';

interface GuestLine {
  book: Book;
  quantity: number;
}

const loadGuestCart = (): GuestLine[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(GUEST_CART_KEY) ?? '[]') as GuestLine[];
    return saved.filter((l) => l.book?.id && l.quantity > 0);
  } catch {
    return [];
  }
};

/** Runs a cart call and turns a failure into a message for the user. */
async function attempt(call: () => Promise<unknown>): Promise<string | null> {
  try {
    await call();
    return null;
  } catch (error) {
    return apiErrorMessage(error, 'Your cart could not be updated.');
  }
}

interface CartProviderProps {
  children: ReactNode;
}

export function CartProvider({ children }: Readonly<CartProviderProps>) {
  const { status } = useAuth();
  const loggedIn = status === 'authenticated';
  const config = useStoreConfig();
  const client = useApolloClient();
  const [guestLines, setGuestLines] = useState<GuestLine[]>(loadGuestCart);
  const cart = useQuery(CART_QUERY, { skip: !loggedIn });
  const wallet = useQuery(WALLET_QUERY, { skip: !loggedIn });

  useEffect(() => localStorage.setItem(GUEST_CART_KEY, JSON.stringify(guestLines)), [guestLines]);

  // Refresh the saved copies of guest books once (price or title may have changed).
  useEffect(() => {
    const ids = loadGuestCart().map((l) => l.book.id);
    if (ids.length === 0) return;
    let active = true;
    Promise.all(
      ids.map((id) =>
        client.query({ query: BOOK_BY_ID_QUERY, variables: { id }, fetchPolicy: 'network-only' }),
      ),
    )
      .then((results) => {
        if (!active) return;
        const fresh = new Map(ids.map((id, i) => [id, results[i]?.data?.book]));
        setGuestLines((prev) =>
          prev.flatMap((l) => {
            const book = fresh.get(l.book.id);
            if (book === null) return []; // no longer in the catalogue
            return [{ ...l, book: book ? toBook(book) : l.book }];
          }),
        );
      })
      .catch(() => {
        // Keep the saved copies; the server prices the cart again after login.
      });
    return () => {
      active = false;
    };
  }, [client]);

  // After login, move the guest cart into the user's cart once.
  const merging = useRef(false);
  useEffect(() => {
    if (!loggedIn || guestLines.length === 0 || merging.current) return;
    merging.current = true;
    client
      .mutate({
        mutation: MERGE_GUEST_CART_MUTATION,
        variables: { items: guestLines.map((l) => ({ bookId: l.book.id, quantity: l.quantity })) },
        refetchQueries: [CART_QUERY],
      })
      .then(() => setGuestLines([]))
      .catch(() => {
        // Kept in the browser; the merge is tried again on the next login or reload.
      })
      .finally(() => {
        merging.current = false;
      });
  }, [loggedIn, guestLines, client]);

  const value = useMemo<CartState>(() => {
    const serverCart = loggedIn ? cart.data?.cart : undefined;
    let lines: CartLine[] = guestLines.map((l) => ({ itemId: null, ...l }));
    if (loggedIn) lines = serverCart ? toCartLines(serverCart) : [];
    const pricing = serverCart
      ? toPriceSummary(serverCart.pricing)
      : estimateGuestPricing(lines, config);
    const pointsBalance = loggedIn ? (wallet.data?.wallet.pointsBalance ?? 0) : 0;

    const setPoints = (points: number) =>
      client.mutate({ mutation: SET_POINTS_MUTATION, variables: { points } });

    const updateGuest = (book: Book, quantity: (current: number) => number) =>
      setGuestLines((prev) => {
        const current = prev.find((l) => l.book.id === book.id)?.quantity ?? 0;
        const next = quantity(current);
        const others = prev.filter((l) => l.book.id !== book.id);
        if (next <= 0) return others;
        return current === 0
          ? [...prev, { book, quantity: next }]
          : prev.map((l) => (l.book.id === book.id ? { ...l, quantity: next } : l));
      });

    return {
      lines,
      loading: loggedIn && cart.loading && !serverCart,
      itemCount: serverCart?.itemCount ?? pricing.itemCount,
      pricing,
      pointsBalance,
      usePoints: pricing.pointsRedeemed > 0,

      addToCart: (book, quantity = 1) =>
        loggedIn
          ? attempt(() =>
              client.mutate({
                mutation: ADD_TO_CART_MUTATION,
                variables: { bookId: book.id, quantity },
              }),
            )
          : attempt(async () => updateGuest(book, (q) => q + quantity)),

      setQuantity: (line, quantity) =>
        line.itemId
          ? attempt(() =>
              client.mutate({
                mutation: UPDATE_CART_ITEM_MUTATION,
                variables: { itemId: line.itemId!, quantity },
              }),
            )
          : attempt(async () => updateGuest(line.book, () => quantity)),

      removeFromCart: (line) =>
        line.itemId
          ? attempt(() =>
              client.mutate({
                mutation: REMOVE_CART_ITEM_MUTATION,
                variables: { itemId: line.itemId! },
              }),
            )
          : attempt(async () => updateGuest(line.book, () => 0)),

      applyCoupon: async (code) =>
        loggedIn
          ? attempt(() =>
              client.mutate({
                mutation: APPLY_COUPON_MUTATION,
                variables: { code: code.trim().toUpperCase() },
              }),
            )
          : 'Log in to use a coupon.',

      removeCoupon: () => attempt(() => client.mutate({ mutation: REMOVE_COUPON_MUTATION })),

      // Ask for the whole balance; if the order allows fewer, use the most it allows.
      setUsePoints: (on) =>
        attempt(async () => {
          try {
            await setPoints(on ? pointsBalance : 0);
          } catch (error) {
            const allowed = Number(apiErrorDetail(error, 'maxPoints') ?? 0);
            if (apiErrorCode(error) === 'POINTS_LIMIT_EXCEEDED' && allowed > 0) {
              await setPoints(allowed);
            } else throw error;
          }
        }),
    };
  }, [loggedIn, cart.data, cart.loading, wallet.data, guestLines, config, client]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
