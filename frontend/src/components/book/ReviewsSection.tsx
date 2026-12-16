import { useMutation } from '@apollo/client/react';
import { useState, type SubmitEvent } from 'react';
import { useLocation } from 'react-router';
import { ADD_REVIEW_MUTATION } from '../../graphql/operations/catalog';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { useAuth } from '../../hooks/useAuth';
import type { Review } from '../../types';
import { apiErrorMessage } from '../../utils/apiError';
import { routes } from '../../utils/routes';
import { TextLink } from '../ui/TextLink';
import { Button } from '../ui/Button';
import { ArrowRightIcon } from '../ui/icons';
import { StarInput, StarRating } from '../ui/StarRating';

/** Reviews list + "Leave Your Review" form (max 100 chars, 1–5 stars). FR-PDP-08, BR-06 */
interface ReviewsSectionProps {
  bookId: string;
  reviews: Review[];
  /** The user has reviewed this book already (one review per book, BR-06). */
  alreadyReviewed: boolean;
  /** Called after a review is saved, to reload the list and the rating. */
  onAdded: () => void;
}

export function ReviewsSection({
  bookId,
  reviews,
  alreadyReviewed,
  onAdded,
}: Readonly<ReviewsSectionProps>) {
  const { user } = useAuth();
  const location = useLocation();
  const [addReview, { loading: saving }] = useMutation(ADD_REVIEW_MUTATION);
  const [comment, setComment] = useState('');
  const [rating, setRating] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const max = useStoreConfig().reviewMaxLength;

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    if (rating === 0) return setError('Please choose a star rating.');
    try {
      await addReview({
        variables: { input: { bookId, rating, comment: comment.trim() || undefined } },
      });
    } catch (err) {
      return setError(apiErrorMessage(err, 'Your review could not be saved.'));
    }
    setComment('');
    setRating(0);
    setError(null);
    setSent(true);
    onAdded();
  };

  return (
    <section aria-labelledby="reviews-heading" className="flex flex-col gap-4">
      <h2 id="reviews-heading" className="text-heading text-fg">
        Reviews
      </h2>
      <div className="grid gap-8 md:grid-cols-2">
        {user && (alreadyReviewed || sent) && (
          <div className="flex flex-col items-start gap-3 bg-layer p-6">
            <p className={`text-body ${sent ? 'text-success' : 'text-fg'}`}>
              {sent ? 'Thanks! Your review was added.' : 'You have reviewed this book.'}
            </p>
          </div>
        )}
        {user && !alreadyReviewed && !sent && (
          <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
            <div className="flex justify-between text-label text-fg-secondary">
              <label htmlFor="review-text">Leave Your Review</label>
              <span aria-live="polite">
                {comment.length}/{max}
              </span>
            </div>
            <textarea
              id="review-text"
              rows={5}
              maxLength={max}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="What did you think of this book?"
              className="resize-y border-b border-line-strong bg-field p-4 text-body text-fg outline-none placeholder:text-fg-placeholder focus-visible:outline-2 focus-visible:outline-focus"
            />
            <div className="flex items-center justify-between gap-4">
              <StarInput
                value={rating}
                onChange={(n) => {
                  setRating(n);
                  setError(null);
                }}
              />
              <Button type="submit" disabled={saving} icon={<ArrowRightIcon size={16} />}>
                Submit
              </Button>
            </div>
            {error && <p className="text-label text-error">{error}</p>}
          </form>
        )}
        {!user && (
          // Writing a review needs an account (addReview is @auth in the schema).
          <div className="flex flex-col items-start gap-3 bg-layer p-6">
            <p className="text-body text-fg">Log in to leave a review.</p>
            <TextLink to={routes.login} state={{ from: location.pathname }}>
              Log in
            </TextLink>
          </div>
        )}

        <ul className="flex flex-col gap-6">
          {reviews.length === 0 && (
            <li className="text-body text-fg-secondary">No reviews yet. Be the first!</li>
          )}
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-col gap-2">
              <p className="text-body-lg text-fg">{r.reviewerName}</p>
              {r.comment && (
                <p className="text-body wrap-anywhere text-fg-secondary">{r.comment}</p>
              )}
              <StarRating value={r.rating} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
