import { useState } from 'react';
import type { Book } from '../../types';

interface BookCoverProps {
  book: Pick<Book, 'slug' | 'title' | 'coverFrontUrl'> & { author: { name: string } };
  /** Use the back cover image instead of the front. */
  src?: string;
  className?: string;
}

// Generated-cover colours (theme tokens bg-cover-1..8); literal class names so Tailwind generates them.
const palette = [
  'bg-cover-1',
  'bg-cover-2',
  'bg-cover-3',
  'bg-cover-4',
  'bg-cover-5',
  'bg-cover-6',
  'bg-cover-7',
  'bg-cover-8',
];
const colourFor = (slug: string) =>
  palette[[...slug].reduce((sum, ch) => sum + (ch.codePointAt(0) ?? 0), 0) % palette.length];

/** Book cover image with a generated fallback when the file is missing. */
export function BookCover({ book, src, className = '' }: Readonly<BookCoverProps>) {
  const [failed, setFailed] = useState(false);
  const url = src ?? book.coverFrontUrl;

  if (failed) {
    return (
      <div
        role="img"
        aria-label={`Cover of ${book.title}`}
        className={`flex aspect-[2/3] flex-col justify-between p-3 text-fg-on-color ${colourFor(book.slug)} ${className}`}
      >
        <span className="text-body font-semibold uppercase leading-tight">{book.title}</span>
        <span className="text-label uppercase">{book.author.name}</span>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={`Cover of ${book.title}`}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`aspect-[2/3] object-cover ${className}`}
    />
  );
}
