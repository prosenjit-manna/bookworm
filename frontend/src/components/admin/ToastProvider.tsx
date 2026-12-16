import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastInput, type ToastTone } from '../../context/ToastContext';
import { CheckmarkIcon, CloseIcon } from '../ui/icons';

interface Toast extends Required<Omit<ToastInput, 'title'>> {
  id: number;
  title?: string;
}

/** Errors stay longer so they can be read; hovering or focusing a toast pauses it. */
const lifetime: Record<ToastTone, number> = { success: 5000, info: 5000, error: 8000 };
const MAX_TOASTS = 3;

const toneClass: Record<ToastTone, string> = {
  success: 'border-success',
  info: 'border-interactive',
  error: 'border-error',
};

function ToastItem({ toast, onDismiss }: Readonly<{ toast: Toast; onDismiss: () => void }>) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(lifetime[toast.tone]);

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(onDismiss, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - started;
    };
  }, [paused, onDismiss]);

  return (
    <li
      className={`pointer-events-auto flex w-[min(24rem,calc(100vw-2rem))] items-start gap-3 border-l-4 bg-layer p-4 text-fg shadow-xl ${toneClass[toast.tone]}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {toast.tone === 'success' && (
        <CheckmarkIcon size={20} className="mt-0.5 shrink-0 text-success" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-body">
        {toast.title && <p className="font-semibold">{toast.title}</p>}
        <p className="text-fg-secondary">{toast.message}</p>
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={onDismiss}
        className="-mt-2 -mr-2 flex h-8 w-8 shrink-0 items-center justify-center hover:bg-layer-hover focus-visible:outline-2 focus-visible:outline-focus"
      >
        <CloseIcon size={16} />
      </button>
    </li>
  );
}

/**
 * Toast notifications for the Admin Console (FR-ADM-02, NFR-01). Two live regions are
 * always on the page, so screen readers announce new toasts: a polite one for success
 * and info, an assertive one for errors. Toasts close by themselves (5 s, errors 8 s),
 * pause while hovered or focused, and at most three show at once.
 */
export function ToastProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(({ message, title, tone = 'success' }: ToastInput) => {
    const id = nextId.current++;
    setToasts((all) => [...all, { id, message, title, tone }].slice(-MAX_TOASTS));
    return id;
  }, []);

  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  // One stable callback per toast, so a toast's timer is not restarted when others change.
  const dismissers = useRef(new Map<number, () => void>());
  const dismisserFor = (id: number) => {
    let fn = dismissers.current.get(id);
    if (!fn) {
      fn = () => {
        dismissers.current.delete(id);
        dismissToast(id);
      };
      dismissers.current.set(id, fn);
    }
    return fn;
  };

  const region = (tones: ToastTone[], live: 'polite' | 'assertive') => (
    <ul
      aria-live={live}
      aria-relevant="additions"
      aria-label="Notifications"
      className="flex flex-col items-end gap-2"
    >
      {toasts
        .filter((t) => tones.includes(t.tone))
        .map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismisserFor(t.id)} />
        ))}
    </ul>
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2">
        {region(['error'], 'assertive')}
        {region(['success', 'info'], 'polite')}
      </div>
    </ToastContext.Provider>
  );
}
