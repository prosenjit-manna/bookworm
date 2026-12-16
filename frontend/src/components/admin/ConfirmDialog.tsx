import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** What will happen, e.g. "Order BW-1042 will be cancelled and its stock returned." */
  message: ReactNode;
  /** Extra fields, e.g. a reason box. They sit inside the dialog's form. */
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** `danger` for actions that cannot be undone or take something away. */
  tone?: 'primary' | 'danger';
  /** While the action runs: the confirm button shows a spinner and both buttons wait. */
  busy?: boolean;
  /** Error from the action, shown in the dialog so the user can try again. */
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Skip the browser's own checks when the fields show inline errors instead. */
  noValidate?: boolean;
}

/**
 * Asks before an admin action (cancel an order, deactivate a book, change stock; FR-ADM-06,
 * BR-10). Built on Modal (focus trap, Escape closes). The confirm button submits the
 * dialog's form, so Enter in a reason field confirms and the browser checks `required`.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'primary',
  busy = false,
  error,
  onConfirm,
  onCancel,
  noValidate = false,
}: Readonly<ConfirmDialogProps>) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) onConfirm();
  };
  const formId = useId();
  const actionsRef = useRef<HTMLDivElement>(null);

  // Start on Cancel, the safe choice. Modal opens the dialog first (child effects run
  // before this one), so the button can take focus now.
  useEffect(() => {
    if (open) actionsRef.current?.querySelector('button')?.focus();
  }, [open]);

  return (
    <Modal
      open={open}
      title={title}
      onClose={() => !busy && onCancel()}
      actions={
        <div ref={actionsRef} className="grid w-full grid-cols-2">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button type="submit" form={formId} variant={tone} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <form id={formId} noValidate={noValidate} onSubmit={submit} className="flex flex-col gap-4">
        <div className="text-body text-fg-secondary">{message}</div>
        {children}
        {error && (
          <p
            role="alert"
            className="border-l-4 border-error bg-background px-4 py-3 text-body text-fg"
          >
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
