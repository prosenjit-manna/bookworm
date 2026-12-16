import { useState } from 'react';
import { BookCard } from '../components/book/BookCard';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { CartIcon } from '../components/ui/icons';
import { QueryFallback } from '../components/ui/QueryFallback';
import { useWishlist } from '../hooks/useWishlist';
import { routes } from '../utils/routes';

/** My Wishlist: saved books with Move to cart and Remove. FR-WSH-01..03 */
export function WishlistPage() {
  const { books, loading, error, refetch, remove, moveToCart } = useWishlist();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (bookId: string, action: (id: string) => Promise<string | null>) => {
    setBusyId(bookId);
    setMessage(await action(bookId));
    setBusyId(null);
  };

  let content;
  if (loading || (error && books.length === 0)) {
    content = (
      <QueryFallback label="your wishlist" error={loading ? undefined : error} onRetry={refetch} />
    );
  } else if (books.length === 0) {
    content = (
      <EmptyState
        message="Your wishlist is empty. Save books you like from their detail page."
        actionLabel="Browse books"
        actionTo={routes.home}
      />
    );
  } else {
    content = (
      <ul className="grid gap-8 bg-layer p-6 md:grid-cols-2 xl:grid-cols-3">
        {books.map((book) => (
          <li key={book.id}>
            <BookCard
              book={book}
              footer={
                <div className="mt-2 flex flex-wrap items-center gap-4">
                  <Button
                    disabled={busyId === book.id}
                    onClick={() => void run(book.id, moveToCart)}
                    icon={<CartIcon size={16} />}
                    aria-label={`Move ${book.title} to cart`}
                  >
                    Move to cart
                  </Button>
                  <button
                    type="button"
                    disabled={busyId === book.id}
                    onClick={() => void run(book.id, remove)}
                    aria-label={`Remove ${book.title} from wishlist`}
                    className="text-body text-link underline hover:text-link-hover"
                  >
                    Remove
                  </button>
                </div>
              }
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="mx-auto flex max-w-content flex-col gap-6 px-4 py-6 lg:px-6">
      <Breadcrumb items={[{ label: 'Home', to: routes.home }, { label: 'My Wishlist' }]} />
      <h1 className="text-heading text-fg">My Wishlist</h1>
      <p role="alert" className="text-body text-error empty:hidden">
        {message}
      </p>

      {content}
    </div>
  );
}
