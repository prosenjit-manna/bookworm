// Session state: login / logout through the GraphQL API, token kept in localStorage,
// session restored on page load with the `me` query. FR-MEM-01, FR-MEM-02, BR-04

import { CombinedGraphQLErrors } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  LOGIN_MUTATION,
  LOGOUT_MUTATION,
  ME_QUERY,
  REGISTER_MUTATION,
  type LoginMutation,
} from '../graphql/operations/auth';
import type { AuthUser } from '../types';
import { AUTH_EXPIRED_EVENT, clearToken, getToken, setToken } from '../utils/authToken';
import { AuthContext, type AuthState, type AuthStatus } from './AuthContext';

interface AuthProviderProps {
  children: ReactNode;
}

const errorMessage = (error: unknown) =>
  CombinedGraphQLErrors.is(error)
    ? (error.errors[0]?.message ?? 'Login failed.')
    : 'Cannot reach the server. Please try again.';

export function AuthProvider({ children }: Readonly<AuthProviderProps>) {
  const client = useApolloClient();
  const [token, setTokenState] = useState<string | null>(getToken);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() => (getToken() ? 'loading' : 'guest'));

  const endSession = useCallback(() => {
    clearToken();
    setTokenState(null);
    setUser(null);
    setStatus('guest');
    void client.clearStore();
  }, [client]);

  // Restore a saved session once on load.
  useEffect(() => {
    const saved = getToken();
    if (!saved) return;
    let active = true;
    client
      .query({ query: ME_QUERY, fetchPolicy: 'network-only' })
      .then(({ data }) => {
        if (!active) return;
        if (data?.me) {
          setUser(data.me);
          setStatus('authenticated');
        } else endSession();
      })
      .catch(() => {
        if (active) endSession();
      });
    return () => {
      active = false;
    };
  }, [client, endSession]);

  // The error link fires this when the API rejects the token.
  useEffect(() => {
    globalThis.addEventListener(AUTH_EXPIRED_EVENT, endSession);
    return () => globalThis.removeEventListener(AUTH_EXPIRED_EVENT, endSession);
  }, [endSession]);

  const startSession = useCallback(
    (payload: LoginMutation['login']) => {
      setToken(payload.token);
      setTokenState(payload.token);
      setUser(payload.user);
      setStatus('authenticated');
      // Books and home rows on screen depend on the user (wishlist flags, Recommended for You).
      void client.refetchQueries({ include: 'active' });
    },
    [client],
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      token,
      status,
      login: async (email, password) => {
        try {
          const { data } = await client.mutate({
            mutation: LOGIN_MUTATION,
            variables: { input: { email: email.trim(), password } },
          });
          if (!data) return 'Login failed.';
          startSession(data.login);
          return null;
        } catch (error) {
          return errorMessage(error);
        }
      },
      register: async (input) => {
        try {
          const { data } = await client.mutate({
            mutation: REGISTER_MUTATION,
            variables: { input: { ...input, email: input.email.trim() } },
          });
          if (!data) return 'Sign-up failed.';
          startSession(data.register);
          return null;
        } catch (error) {
          return errorMessage(error);
        }
      },
      logout: async () => {
        try {
          await client.mutate({ mutation: LOGOUT_MUTATION });
        } catch {
          // The session ends locally even if the server call fails.
        }
        endSession();
      },
    }),
    [user, token, status, client, endSession, startSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
