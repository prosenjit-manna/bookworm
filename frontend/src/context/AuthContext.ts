import { createContext } from 'react';
import type { RegisterVariables } from '../graphql/operations/auth';
import type { AuthUser } from '../types';

/** loading = restoring a saved session on page load. */
export type AuthStatus = 'loading' | 'guest' | 'authenticated';

export interface AuthState {
  user: AuthUser | null;
  /** JWT sent by the Apollo auth link. */
  token: string | null;
  status: AuthStatus;
  /** Returns an error message, or null when logged in. FR-MEM-01 */
  login: (email: string, password: string) => Promise<string | null>;
  /** Creates the account and logs in. Returns an error message, or null. */
  register: (input: RegisterVariables['input']) => Promise<string | null>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);
