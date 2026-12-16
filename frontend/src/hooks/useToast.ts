import { useContext } from 'react';
import { ToastContext, type ToastContextValue } from '../context/ToastContext';

/** Show short confirmations and errors after an action (Admin Console, FR-ADM-02). */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
