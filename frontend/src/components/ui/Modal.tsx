import { useEffect, useId, useRef, type ReactNode } from 'react';
import { CloseIcon } from './icons';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Buttons shown at the bottom, e.g. Cancel / Confirm. */
  actions?: ReactNode;
}

/**
 * Accessible dialog built on the native <dialog> element: focus moves inside,
 * Esc and the close button call onClose, and the rest of the page is inert.
 */
export function Modal({ open, onClose, title, children, actions }: Readonly<ModalProps>) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] bg-layer text-fg shadow-2xl backdrop:bg-background/70"
    >
      <div className="flex items-start justify-between gap-4 p-4">
        <h2 id={titleId} className="text-heading text-fg">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-8 w-8 items-center justify-center text-fg hover:bg-layer-hover"
        >
          <CloseIcon size={16} />
        </button>
      </div>
      <div className="px-4 pb-6 text-body text-fg-secondary">{children}</div>
      {actions && <div className="flex justify-end">{actions}</div>}
    </dialog>
  );
}
