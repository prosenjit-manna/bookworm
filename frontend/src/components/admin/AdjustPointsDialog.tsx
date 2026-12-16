import { useApolloClient, useMutation } from '@apollo/client/react';
import { useId, useRef, useState } from 'react';
import {
  ADJUST_REASON_MAX,
  ADMIN_ADJUST_POINTS_MUTATION,
  MAX_POINTS_ADJUSTMENT,
  accountName,
  type AdminAccount,
} from '../../graphql/operations/adminCustomers';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { pluralize } from '../../utils/format';
import { FormDialog, serverFieldErrors, useFocusFirstError, type Errors } from './FormDialog';
import { TextArea, TextInput } from './FormFields';

type Direction = 'add' | 'remove';

const limit = MAX_POINTS_ADJUSTMENT.toLocaleString('en-IN');

/** The same checks as the API; a removal may not take the balance below 0. */
function pointsError(text: string, direction: Direction, balance: number) {
  const value = text.trim();
  if (!value) return 'Enter the number of points';
  if (!/^\d+$/.test(value)) return 'Enter a whole number, e.g. 50';
  const points = Number(value);
  if (points === 0) return 'Enter a number other than 0';
  if (points > MAX_POINTS_ADJUSTMENT) return `At most ${limit} points at a time`;
  if (direction === 'remove' && points > balance)
    return balance === 0
      ? 'The balance is 0 points, so there are none to remove.'
      : `The balance is ${balance} points, so at most ${balance} can be removed.`;
  return undefined;
}

interface AdjustPointsDialogProps {
  open: boolean;
  account: Pick<AdminAccount, 'id' | 'firstName' | 'lastName' | 'pointsBalance'>;
  onClose: () => void;
}

/**
 * Add or remove a customer's gift points with a reason (T-11.15, FR-ADM-15). The entry shows
 * in the customer's points history here and in their own wallet history (FR-PAY-07).
 */
export function AdjustPointsDialog({ open, account, onClose }: Readonly<AdjustPointsDialogProps>) {
  const { showToast } = useToast();
  const client = useApolloClient();
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useFocusFirstError(formRef);
  const directionName = useId();
  const [direction, setDirection] = useState<Direction>('add');
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [adjust, { loading }] = useMutation(ADMIN_ADJUST_POINTS_MUTATION, {
    // The history on the page, and the list's points column and sort.
    refetchQueries: ['AdminCustomer'],
    awaitRefetchQueries: true,
    update: (cache) => {
      cache.evict({ id: 'ROOT_QUERY', fieldName: 'adminCustomers' });
      cache.gc();
    },
  });
  const balance = account.pointsBalance;
  const name = accountName(account);

  const clear = (field: string) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const amount = /^\d+$/.test(points.trim()) ? Number(points.trim()) : undefined;
  const newBalance =
    amount === undefined ? undefined : balance + (direction === 'add' ? amount : -amount);

  const submit = async () => {
    const next: Errors = {
      points: pointsError(points, direction, balance),
      reason: reason.trim() ? undefined : 'Enter the reason',
    };
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      setFormError(undefined);
      focusErrors();
      return;
    }
    const change = (direction === 'add' ? 1 : -1) * Number(points.trim());
    try {
      const { data } = await adjust({
        variables: { userId: account.id, points: change, reason: reason.trim() },
      });
      showToast({
        message: `${change > 0 ? 'Added' : 'Removed'} ${pluralize(Math.abs(change), 'point')} ${
          change > 0 ? 'to' : 'from'
        } ${name}’s balance. New balance: ${pluralize(data?.adminAdjustPoints.pointsBalance ?? balance + change, 'point')}.`,
      });
      onClose();
    } catch (e) {
      const fieldErrors = serverFieldErrors(e);
      if (fieldErrors) {
        setErrors(fieldErrors);
        setFormError(undefined);
        focusErrors();
        // The balance changed since the page loaded: show the current one.
        if (fieldErrors.points) void client.refetchQueries({ include: ['AdminCustomer'] });
      } else setFormError(apiErrorMessage(e, 'The points could not be changed. Please try again.'));
    }
  };

  return (
    <FormDialog
      open={open}
      title="Adjust gift points"
      saveLabel={direction === 'add' ? 'Add points' : 'Remove points'}
      saving={loading}
      formError={formError}
      onSubmit={() => void submit()}
      onClose={onClose}
      formRef={formRef}
    >
      <p className="text-body text-fg">
        {name} has {pluralize(balance, 'point')}.
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-label text-fg-secondary">Change</legend>
        <div className="flex flex-wrap gap-6">
          {(
            [
              ['add', 'Add points'],
              ['remove', 'Remove points'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-10 items-center gap-3 text-body text-fg">
              <input
                type="radio"
                name={directionName}
                value={value}
                checked={direction === value}
                onChange={() => {
                  setDirection(value);
                  clear('points');
                }}
                className="h-5 w-5 accent-interactive"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <TextInput
        label="Points"
        required
        inputMode="numeric"
        autoComplete="off"
        maxLength={7}
        value={points}
        error={errors.points}
        hint={
          !errors.points && newBalance !== undefined && newBalance >= 0 && amount
            ? `New balance: ${pluralize(newBalance, 'point')}.`
            : `A whole number, at most ${limit}.`
        }
        onChange={(e) => {
          setPoints(e.target.value);
          clear('points');
        }}
      />
      <TextArea
        label="Reason"
        required
        rows={3}
        maxLength={ADJUST_REASON_MAX}
        value={reason}
        error={errors.reason}
        hint="Saved with the entry in the points history, which the customer sees too, e.g. “Sorry for the late delivery”."
        onChange={(e) => {
          setReason(e.target.value);
          clear('reason');
        }}
      />
    </FormDialog>
  );
}
