import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

/** Logged-in user, token and login / logout. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
