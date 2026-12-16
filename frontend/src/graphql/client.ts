// Apollo Client: HTTP endpoint from env, JWT auth header, central error handling. T-2.5

import {
  ApolloClient,
  ApolloLink,
  CombinedGraphQLErrors,
  HttpLink,
  InMemoryCache,
} from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { ErrorLink } from '@apollo/client/link/error';
import { AUTH_EXPIRED_EVENT, clearToken, getToken } from '../utils/authToken';

export const GRAPHQL_URL = import.meta.env.VITE_GRAPHQL_URL ?? '/graphql';

const httpLink = new HttpLink({ uri: GRAPHQL_URL });

/** Adds `Authorization: Bearer <JWT>` when the user is logged in. FR-MEM-05 */
const authLink = new SetContextLink(({ headers }) => {
  const token = getToken();
  return token ? { headers: { ...headers, authorization: `Bearer ${token}` } } : {};
});

/**
 * Logs errors in development and ends the session when the API says the token is
 * no longer valid (UNAUTHENTICATED while a token was sent). Pages still get the
 * error through `error` from useQuery / useMutation to show a message.
 */
const errorLink = new ErrorLink(({ error, operation }) => {
  if (CombinedGraphQLErrors.is(error)) {
    const unauthenticated = error.errors.some((e) => e.extensions?.code === 'UNAUTHENTICATED');
    if (unauthenticated && getToken()) {
      clearToken();
      globalThis.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    if (import.meta.env.DEV) {
      for (const e of error.errors) {
        console.warn(`[GraphQL] ${operation.operationName}: ${e.message}`, e.extensions?.code);
      }
    }
  } else if (import.meta.env.DEV) {
    console.warn(`[Network] ${operation.operationName}: ${error.message}`);
  }
});

export const apolloClient = new ApolloClient({
  link: ApolloLink.from([errorLink, authLink, httpLink]),
  cache: new InMemoryCache(),
});
