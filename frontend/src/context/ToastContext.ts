import { createContext } from 'react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastInput {
  /** Short message, e.g. "Order BW-1042 marked as shipped." */
  message: string;
  tone?: ToastTone;
  /** Optional bold first line. */
  title?: string;
}

export interface ToastContextValue {
  /** Shows a toast and returns its id. */
  showToast: (toast: ToastInput) => number;
  dismissToast: (id: number) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);
