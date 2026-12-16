import { pluralize } from '../../utils/format';
import { StarIcon } from './icons';

interface StarRatingProps {
  value: number;
  size?: number;
}

/** Read-only 5-star rating. FR-PDP-05 */
export function StarRating({ value, size = 16 }: Readonly<StarRatingProps>) {
  return (
    <span
      className="inline-flex gap-1 text-rating"
      role="img"
      aria-label={`Rated ${value} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon key={n} size={size} filled={n <= Math.round(value)} />
      ))}
    </span>
  );
}

interface StarInputProps {
  value: number;
  onChange: (value: number) => void;
}

/** Clickable 1–5 star selector for the review form. BR-06 */
export function StarInput({ value, onChange }: Readonly<StarInputProps>) {
  return (
    <div role="radiogroup" aria-label="Your rating" className="inline-flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={pluralize(n, 'star')}
          onClick={() => onChange(n)}
          className={n <= value ? 'text-rating' : 'text-fg'}
        >
          <StarIcon size={24} filled={n <= value} />
        </button>
      ))}
    </div>
  );
}
