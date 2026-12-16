import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Book } from '../../types';
import { formatPrice } from '../../utils/format';
import { routes } from '../../utils/routes';
import { AuthorByline } from './AuthorByline';
import { BookCover } from './BookCover';
import { BookTags } from './BookTags';
import { DeliveryEstimate } from './DeliveryEstimate';

interface BookCardProps {
  book: Book;
  /** Extra content under the price, e.g. a quantity stepper in the cart. */
  footer?: ReactNode;
  /** Override the price shown (e.g. unit price on an order). */
  price?: number;
  coverClassName?: string;
}

/**
 * Horizontal book card used on the home page, Related Reads, cart and confirmation.
 * Shows cover, title, author, short description, format, tags, price and delivery date.
 * FR-CAT-10, FR-CRT-03, FR-CNF-02
 */
export function BookCard({
  book,
  footer,
  price,
  coverClassName = 'w-cover',
}: Readonly<BookCardProps>) {
  return (
    <article className="flex gap-3">
      <Link to={routes.book(book.slug)} className="shrink-0" aria-hidden="true" tabIndex={-1}>
        <BookCover book={book} className={coverClassName} />
      </Link>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-heading-sm font-light text-fg">
          <Link to={routes.book(book.slug)} className="hover:underline">
            {book.title}
          </Link>
        </h3>
        <AuthorByline author={book.author} />
        <p className="line-clamp-2 text-label text-fg-secondary">{book.shortDescription}</p>
        <p className="mt-2 text-label text-fg">{book.format.name}</p>
        <BookTags tags={book.tags} />
        <p className="mt-2 text-heading-sm font-semibold text-fg">
          {formatPrice(price ?? book.price)}
        </p>
        <DeliveryEstimate isDigital={book.format.isDigital} />
        {footer && <div className="mt-3">{footer}</div>}
      </div>
    </article>
  );
}
