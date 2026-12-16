import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { AuthorByline } from '../components/book/AuthorByline';
import { BookCard } from '../components/book/BookCard';
import { BookCover } from '../components/book/BookCover';
import { BookTags } from '../components/book/BookTags';
import { DeliveryEstimate } from '../components/book/DeliveryEstimate';
import { ReviewsSection } from '../components/book/ReviewsSection';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { Button } from '../components/ui/Button';
import { QueryFallback } from '../components/ui/QueryFallback';
import {
  BookmarkIcon,
  CartIcon,
  CurrencyIcon,
  LanguageIcon,
  StarIcon,
} from '../components/ui/icons';
import { StarRating } from '../components/ui/StarRating';
import { TextLink } from '../components/ui/TextLink';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useWishlist } from '../hooks/useWishlist';
import { BOOK_DETAIL_QUERY, toBook } from '../graphql/operations/catalog';
import { formatPrice } from '../utils/format';
import { routes } from '../utils/routes';
import { NotFoundPage } from './NotFoundPage';

/**
 * Book detail page (wireframe: book-details.png).
 * FR-PDP-01..09, FR-CRT-01
 */
export function BookDetailsPage() {
  const { slug = '' } = useParams();
  const { data, error, refetch } = useQuery(BOOK_DETAIL_QUERY, { variables: { slug } });
  const { addToCart } = useCart();
  // Result of the last Add to Cart / wishlist action, shown under the buttons.
  const [notice, setNotice] = useState<{ ok: boolean; text: string; toCheckout?: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const wishlist = useWishlist();
  const navigate = useNavigate();
  const location = useLocation();

  if (!data) {
    return (
      <div className="mx-auto max-w-content px-4 py-6 lg:px-6">
        <QueryFallback label="this book" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!data.book) return <NotFoundPage />;

  const detail = data.book;
  const book = toBook(detail);
  const crumbs = [
    { label: 'Home', to: routes.home },
    ...detail.breadcrumb.map((c) => ({ label: c.name, to: routes.category(c.slug) })),
  ];
  const related = detail.relatedBooks.map(toBook);
  const wishlisted = wishlist.has(book.id);

  const act = async (action: () => Promise<string | null>, success: string, toCheckout = false) => {
    setBusy(true);
    const failure = await action();
    setBusy(false);
    setNotice(failure ? { ok: false, text: failure } : { ok: true, text: success, toCheckout });
  };

  // Wishlist needs a login (BR-04); guests come back here afterwards.
  const toggleWishlist = () => {
    if (!user) {
      void navigate(routes.login, { state: { from: location.pathname } });
      return;
    }
    void (wishlisted
      ? act(() => wishlist.remove(book.id), 'Removed from your wishlist.')
      : act(() => wishlist.add(book.id), 'Saved to your wishlist.'));
  };

  return (
    <div className="mx-auto grid max-w-content gap-8 px-4 py-6 lg:grid-cols-[1fr_var(--spacing-related)] lg:gap-0 lg:px-6">
      <div className="flex min-w-0 flex-col gap-10 lg:pr-8">
        <Breadcrumb items={crumbs} />

        {/* Covers + details */}
        <div className="flex flex-col gap-6 xl:flex-row">
          {/* shrink-0 stops the covers sliding under the details; items-start keeps them 2:3.
              With a back cover both are narrower on xl so the details keep their room. */}
          <div className="flex shrink-0 items-start gap-3">
            <BookCover
              book={book}
              className={
                book.coverBackUrl
                  ? 'w-40 sm:w-cover-lg xl:w-56 2xl:w-cover-lg'
                  : 'w-40 sm:w-cover-lg'
              }
            />
            {book.coverBackUrl && (
              <BookCover
                book={book}
                src={book.coverBackUrl}
                className="hidden w-40 sm:block sm:w-cover-lg xl:w-56 2xl:w-cover-lg"
              />
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <h1 className="text-heading-lg font-light text-fg">{book.title}</h1>
            <AuthorByline author={book.author} className="text-body" />
            <p className="text-body text-fg-secondary">{book.shortDescription}</p>
            {book.publisher && (
              <p className="text-label text-fg-secondary">
                Published by:{' '}
                <TextLink to={routes.publisher(book.publisher.slug)}>
                  {book.publisher.name}
                </TextLink>
              </p>
            )}
            <p className="mt-2 text-label text-fg">{book.format.name}</p>
            <BookTags tags={book.tags} />

            <p className="mt-4 text-display font-semibold text-fg">{formatPrice(book.price)}</p>
            <DeliveryEstimate isDigital={book.format.isDigital} />

            <div className="mt-4 flex flex-wrap gap-4">
              <Button
                onClick={() => void act(() => addToCart(book), 'Added to your cart.', true)}
                disabled={busy}
                icon={<CartIcon size={16} />}
                className="w-44"
              >
                Add to Cart
              </Button>
              <Button
                variant="secondary"
                onClick={toggleWishlist}
                disabled={busy}
                aria-pressed={wishlisted}
                icon={<BookmarkIcon size={16} />}
                className="w-48"
              >
                {wishlisted ? 'In Wishlist' : 'Add to Wishlist'}
              </Button>
            </div>
            <p
              aria-live="polite"
              className={`min-h-5 text-label ${notice?.ok === false ? 'text-error' : 'text-success'}`}
            >
              {notice?.text}{' '}
              {notice?.toCheckout && <TextLink to={routes.checkout}>Go to checkout</TextLink>}
            </p>

            <dl className="mt-2 grid grid-cols-3 gap-6 text-body">
              <div className="flex gap-2">
                <LanguageIcon size={16} className="mt-0.5 text-fg-secondary" />
                <div>
                  <dt className="text-fg">Language</dt>
                  <dd>
                    <TextLink to={routes.language(book.language.code)}>
                      {book.language.name}
                    </TextLink>
                  </dd>
                </div>
              </div>
              <div className="flex gap-2">
                <StarIcon size={16} filled={false} className="mt-0.5 text-fg-secondary" />
                <div>
                  <dt className="text-fg">Rating</dt>
                  <dd>
                    {book.ratingCount > 0 ? (
                      <StarRating value={book.ratingAvg} />
                    ) : (
                      <span className="text-fg-secondary">No ratings</span>
                    )}
                  </dd>
                </div>
              </div>
              <div className="flex gap-2">
                <CurrencyIcon size={16} className="mt-0.5 text-fg-secondary" />
                <div>
                  <dt className="text-fg">Sells</dt>
                  <dd className="font-semibold text-fg">{book.copiesSold} copies sold</dd>
                </div>
              </div>
            </dl>
          </div>
        </div>

        {/* About the writer */}
        <section aria-labelledby="writer-heading" className="flex flex-col gap-4">
          <h2 id="writer-heading" className="text-heading text-fg">
            About the writer
          </h2>
          <div className="flex flex-col gap-4 sm:flex-row">
            {book.author.photoUrl ? (
              <img
                src={book.author.photoUrl}
                alt={book.author.name}
                className="h-32 w-32 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-32 w-32 shrink-0 items-center justify-center rounded-full bg-layer text-heading-lg text-fg-secondary"
              >
                {book.author.name.charAt(0)}
              </span>
            )}
            <div className="flex flex-col gap-2">
              <p className="text-heading text-fg">{book.author.name}</p>
              <p className="text-body text-fg-secondary">{book.author.bio}</p>
            </div>
          </div>
        </section>

        <ReviewsSection
          bookId={book.id}
          reviews={detail.reviews.items}
          alreadyReviewed={detail.myReview !== null}
          onAdded={() => void refetch()}
        />
      </div>

      {/* Related Reads */}
      <aside
        aria-labelledby="related-heading"
        className="flex flex-col gap-6 border-line lg:border-l lg:pl-4"
      >
        <h2 id="related-heading" className="text-heading text-fg">
          Related Reads
        </h2>
        {related.map((b) => (
          <BookCard key={b.slug} book={b} coverClassName="w-36" />
        ))}
      </aside>
    </div>
  );
}
