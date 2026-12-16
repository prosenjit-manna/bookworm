import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import {
  ADMIN_SET_BOOK_ACTIVE_MUTATION,
  evictCatalogue,
} from '../../graphql/operations/adminBooks';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { Button } from '../ui/Button';
import { ConfirmDialog } from './ConfirmDialog';

interface BookActiveButtonProps {
  book: { id: string; title: string; isActive: boolean };
  /** `link`: a small text button for table rows; `button`: a full button for page headers. */
  look?: 'link' | 'button';
  /** Called with the new state after the change. */
  onChanged?: (active: boolean) => void;
}

/**
 * Hide or show a book in the shop (T-11.7, BR-10). Books are never deleted: hiding takes
 * the book out of the catalogue, search, carts and wishlists, and past orders keep it as
 * bought. Hiding asks first; showing again happens at once.
 */
export function BookActiveButton({
  book,
  look = 'link',
  onChanged,
}: Readonly<BookActiveButtonProps>) {
  const { showToast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [setActive, { loading }] = useMutation(ADMIN_SET_BOOK_ACTIVE_MUTATION, {
    update: evictCatalogue,
  });

  const change = async (active: boolean) => {
    setError(undefined);
    try {
      await setActive({ variables: { id: book.id, active } });
      setConfirming(false);
      showToast({
        message: active
          ? `“${book.title}” is back in the shop.`
          : `“${book.title}” is hidden from the shop.`,
      });
      onChanged?.(active);
    } catch (e) {
      const message = apiErrorMessage(e, 'The book could not be changed. Please try again.');
      if (confirming) setError(message);
      else showToast({ tone: 'error', message });
    }
  };

  const label = book.isActive ? 'Hide' : 'Show';
  const onClick = () => {
    if (book.isActive) {
      setError(undefined);
      setConfirming(true);
    } else void change(true);
  };

  return (
    <>
      {look === 'button' ? (
        <Button
          variant={book.isActive ? 'danger' : 'primary'}
          loading={loading && !confirming}
          onClick={onClick}
        >
          {book.isActive ? 'Hide from shop' : 'Show in shop'}
        </Button>
      ) : (
        <button
          type="button"
          onClick={onClick}
          disabled={loading}
          className="text-body whitespace-nowrap text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50"
        >
          {label}
          <span className="sr-only"> “{book.title}”</span>
        </button>
      )}
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title="Hide this book from the shop?"
        message={
          <>
            <span className="block font-semibold text-fg">{book.title}</span>
            It disappears from the catalogue, search, carts and wishlists at once. Past orders keep
            it as bought. You can show it again at any time.
          </>
        }
        confirmLabel="Hide book"
        cancelLabel="Keep in shop"
        busy={loading}
        error={error}
        onConfirm={() => void change(false)}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
