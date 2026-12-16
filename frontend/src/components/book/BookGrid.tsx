import type { Book } from '../../types';
import { BookCard } from './BookCard';

interface BookGridProps {
  title?: string;
  books: Book[];
}

/** A titled row/grid of book cards ("Recommended for You", search results...). FR-CAT-09 */
export function BookGrid({ title, books }: Readonly<BookGridProps>) {
  const headingId = title ? `section-${title.toLowerCase().replace(/\W+/g, '-')}` : undefined;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      {title && (
        <h2 id={headingId} className="text-heading text-fg">
          {title}
        </h2>
      )}
      <div className="grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
        {books.map((book) => (
          <BookCard key={book.slug} book={book} />
        ))}
      </div>
    </section>
  );
}
