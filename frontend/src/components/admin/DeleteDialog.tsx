import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useToast } from '../../hooks/useToast';
import { apiErrorCode, apiErrorMessage } from '../../utils/apiError';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from './ConfirmDialog';

interface DeleteDialogProps<T extends { id: string; name: string }> {
  /** What is deleted, in words: "writer", "category". */
  noun: string;
  /** The row to delete; null when closed. */
  item: T | null;
  /** Why it cannot be deleted (e.g. books use it), known from the list; undefined: it can. */
  blockedReason: (item: T) => string | undefined;
  /** Shown under the reason, e.g. a link to the books that use it. */
  blockedExtra?: (item: T) => ReactNode;
  /** What deleting does, under the name in the confirm dialog. */
  confirmMessage: ReactNode;
  /** Runs the delete mutation; throws its error. */
  onDelete: (item: T) => Promise<unknown>;
  onClose: () => void;
  /** After a delete: the row's buttons are gone, so focus moves elsewhere. */
  afterDelete: () => void;
}

/**
 * Delete for admin rows that may still be in use (writers, publishers, categories; BR-10).
 * When the list already says it is in use, a "cannot be deleted" dialog explains why and
 * what to do. Otherwise it asks first; if the API refuses with IN_USE (something was added
 * meanwhile), it switches to the "cannot be deleted" view with the API's message.
 */
export function DeleteDialog<T extends { id: string; name: string }>({
  noun,
  item,
  blockedReason,
  blockedExtra,
  confirmMessage,
  onDelete,
  onClose,
  afterDelete,
}: Readonly<DeleteDialogProps<T>>) {
  const { showToast } = useToast();
  const [error, setError] = useState<string>();
  const [blocked, setBlocked] = useState<string>();
  const [busy, setBusy] = useState(false);
  const okButton = useRef<HTMLButtonElement>(null);
  // The last item stays shown while its dialog closes.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) {
    setShown(item);
    setError(undefined);
    setBlocked(undefined);
  }

  const blockedMessage = blocked ?? (shown ? blockedReason(shown) : undefined);
  const blockedOpen = item !== null && blockedMessage !== undefined;

  // After a delete, once the dialog has closed (it puts focus back on the row's Delete
  // button, which is about to go), move focus to something that stays.
  const [moveFocus, setMoveFocus] = useState(false);
  useEffect(() => {
    if (moveFocus && item === null) {
      setMoveFocus(false);
      afterDelete();
    }
  }, [moveFocus, item, afterDelete]);

  useEffect(() => {
    if (blockedOpen) okButton.current?.focus();
  }, [blockedOpen]);

  const confirm = async () => {
    if (!item || busy) return;
    setError(undefined);
    setBusy(true);
    try {
      await onDelete(item);
      setMoveFocus(true);
      onClose();
      showToast({ message: `“${item.name}” deleted.` });
    } catch (e) {
      if (apiErrorCode(e) === 'IN_USE') setBlocked(apiErrorMessage(e));
      else setError(apiErrorMessage(e, `The ${noun} could not be deleted. Please try again.`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        open={blockedOpen}
        title={`“${shown?.name ?? ''}” cannot be deleted`}
        onClose={onClose}
        actions={
          <div className="grid w-full grid-cols-1">
            <Button ref={okButton} variant="secondary" onClick={onClose}>
              OK
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <p role="alert" className="text-body text-fg">
            {blockedMessage}
          </p>
          {shown && blockedExtra?.(shown)}
        </div>
      </Modal>
      <ConfirmDialog
        open={item !== null && !blockedOpen}
        tone="danger"
        title={`Delete this ${noun}?`}
        message={
          <>
            <span className="block font-semibold text-fg">{shown?.name}</span>
            {confirmMessage}
          </>
        }
        confirmLabel={`Delete ${noun}`}
        cancelLabel={`Keep ${noun}`}
        busy={busy}
        error={error}
        onConfirm={() => void confirm()}
        onCancel={onClose}
      />
    </>
  );
}
