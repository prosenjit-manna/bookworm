// Small admin forms in a dialog (writers, publishers, categories): the dialog, the API's
// field errors and moving focus to the first field with an error.

import { useEffect, useId, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { apiErrorCode } from '../../utils/apiError';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

/** Field errors of a form, by field name. */
export type Errors = Record<string, string | undefined>;

/** The API's field errors ("input.name" → "name"), or undefined for other errors. */
export function serverFieldErrors(error: unknown): Errors | undefined {
  if (apiErrorCode(error) !== 'BAD_USER_INPUT') return undefined;
  const raw = (error as { errors?: { extensions?: { fieldErrors?: Errors } }[] }).errors?.[0]
    ?.extensions?.fieldErrors;
  if (!raw) return undefined;
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.replace(/^input\./, ''), v]));
}

interface FormDialogProps {
  open: boolean;
  title: string;
  saveLabel: string;
  saving: boolean;
  /** Uploads still running: Save waits. */
  busy?: boolean;
  formError?: string;
  onSubmit: () => void;
  onClose: () => void;
  formRef: RefObject<HTMLFormElement | null>;
  children: ReactNode;
}

/** Modal with a form: Save submits it (Enter too), Cancel and Escape close it. */
export function FormDialog({
  open,
  title,
  saveLabel,
  saving,
  busy = false,
  formError,
  onSubmit,
  onClose,
  formRef,
  children,
}: Readonly<FormDialogProps>) {
  const formId = useId();
  // Start in the first field (Modal has opened the dialog by now: child effects run first).
  useEffect(() => {
    if (open) formRef.current?.querySelector<HTMLElement>('input, textarea')?.focus();
  }, [open, formRef]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!saving && !busy) onSubmit();
  };

  return (
    <Modal
      open={open}
      title={title}
      onClose={() => !saving && onClose()}
      actions={
        <div className="grid w-full grid-cols-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving} disabled={busy}>
            {saveLabel}
          </Button>
        </div>
      }
    >
      <form ref={formRef} id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-label text-fg-secondary">
          Fields marked <span className="text-error">*</span> are required.
        </p>
        {children}
        {formError && (
          <p
            role="alert"
            className="border-l-4 border-error bg-background px-4 py-3 text-body text-fg"
          >
            {formError}
          </p>
        )}
      </form>
    </Modal>
  );
}

/**
 * Returns a function that moves focus to the first field with an error once React has
 * shown the errors (an effect, so it also works after an awaited save).
 */
export function useFocusFirstError(formRef: RefObject<HTMLFormElement | null>) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (tick)
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"] button')
        ?.focus();
  }, [tick, formRef]);
  return () => setTick((t) => t + 1);
}
