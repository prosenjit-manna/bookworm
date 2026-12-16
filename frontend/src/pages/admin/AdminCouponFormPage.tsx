import { useMutation, useQuery } from '@apollo/client/react';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { CouponActiveButton } from '../../components/admin/CouponActiveButton';
import { serverFieldErrors, type Errors } from '../../components/admin/FormDialog';
import { TextInput } from '../../components/admin/FormFields';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { Button } from '../../components/ui/Button';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  ADMIN_COUPON_QUERY,
  ADMIN_CREATE_COUPON_MUTATION,
  ADMIN_UPDATE_COUPON_MUTATION,
  couponStatusHint,
  couponStatusLabel,
  toAdminCoupon,
  toCouponFormValues,
  toCouponInput,
  type AdminCoupon,
  type CouponFormValues,
} from '../../graphql/operations/adminCoupons';
import { useToast } from '../../hooks/useToast';
import { apiErrorCode, apiErrorMessage } from '../../utils/apiError';
import { pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';
import { couponStatusTone } from './AdminCouponsPage';

type Field = keyof CouponFormValues;

/** Same limits as the API (AdminCouponInput). */
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const MAX_AMOUNT = 99_999_999.99;
const MAX_USES = 1_000_000;
const MAX_PER_CUSTOMER = 1000;

/** Today in the browser's time zone, as YYYY-MM-DD (the default first day). */
const today = () => new Date().toLocaleDateString('en-CA');

/** An amount field: empty → undefined (let the caller decide), else its own error. */
function amountError(text: string, { allowZero }: { allowZero: boolean }): string | undefined {
  const value = text.trim();
  if (!AMOUNT_PATTERN.test(value)) return 'Use a number with at most 2 decimals, e.g. 149.50';
  const n = Number(value);
  if (allowZero ? n < 0 : n <= 0)
    return allowZero ? 'Cannot be negative' : 'Enter an amount more than 0';
  if (n > MAX_AMOUNT) return 'The amount is too high';
  return undefined;
}

/** Whole number in [min, max]; undefined when fine. */
function countError(text: string, min: number, max: number): string | undefined {
  if (!/^\d+$/.test(text.trim())) return 'Use a whole number';
  const n = Number(text);
  if (n < min) return `Use ${min} or more`;
  if (n > max) return `At most ${max.toLocaleString('en-IN')}`;
  return undefined;
}

/** The same checks as the API, so most mistakes show before saving. */
function validateCoupon(v: CouponFormValues, usedCount: number): Partial<Record<Field, string>> {
  const e: Partial<Record<Field, string>> = {};
  if (!CODE_PATTERN.test(v.code.trim().toUpperCase()))
    e.code = 'Use 3–30 letters, numbers, dashes or underscores, e.g. WELCOME100';
  if (v.description.trim().length > 255) e.description = 'At most 255 characters';
  if (!v.discountValue.trim())
    e.discountValue = v.discountType === 'percent' ? 'Enter the percent' : 'Enter the amount';
  else {
    e.discountValue = amountError(v.discountValue, { allowZero: false });
    const n = Number(v.discountValue);
    if (!e.discountValue && v.discountType === 'percent' && (n < 1 || n > 100))
      e.discountValue = 'A percent discount is 1 to 100';
  }
  if (v.discountType === 'percent' && v.maxDiscount.trim())
    e.maxDiscount = amountError(v.maxDiscount, { allowZero: false });
  if (v.minOrderAmount.trim())
    e.minOrderAmount = amountError(v.minOrderAmount, { allowZero: true });
  if (!v.validFrom) e.validFrom = 'Choose the first day';
  if (v.validFrom && v.validTo && v.validTo < v.validFrom)
    e.validTo = 'The last day must be on or after the first day';
  if (v.usageLimit.trim()) {
    e.usageLimit = countError(v.usageLimit, 1, MAX_USES);
    if (!e.usageLimit && Number(v.usageLimit) < usedCount)
      e.usageLimit = `Already used ${usedCount} times, so the limit cannot be lower. Deactivate the coupon to stop it.`;
  }
  e.perUserLimit = v.perUserLimit.trim()
    ? countError(v.perUserLimit, 1, MAX_PER_CUSTOMER)
    : 'Enter how often one customer can use it';
  if (
    !e.perUserLimit &&
    !e.usageLimit &&
    v.usageLimit.trim() &&
    Number(v.perUserLimit) > Number(v.usageLimit)
  )
    e.perUserLimit = 'Cannot be more than the total limit';
  for (const key of Object.keys(e) as Field[]) if (!e[key]) delete e[key];
  return e;
}

function Section({
  title,
  description,
  children,
}: Readonly<{ title: string; description?: string; children: ReactNode }>) {
  const id = `coupon-${title.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 bg-layer p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-heading text-fg">
          {title}
        </h2>
        {description && <p className="text-label text-fg-secondary">{description}</p>}
      </div>
      {children}
    </section>
  );
}

interface CouponFormProps {
  coupon?: AdminCoupon;
  initial: CouponFormValues;
  backTo: string;
}

/** Every field of a coupon (T-11.11, FR-ADM-12), with inline errors from both sides. */
function CouponForm({ coupon, initial, backTo }: Readonly<CouponFormProps>) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const typeName = useId();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [create, created] = useMutation(ADMIN_CREATE_COUPON_MUTATION, {
    update: (cache) => cache.evict({ id: 'ROOT_QUERY', fieldName: 'adminCoupons' }),
  });
  const [update, updated] = useMutation(ADMIN_UPDATE_COUPON_MUTATION, {
    update: (cache) => cache.evict({ id: 'ROOT_QUERY', fieldName: 'adminCoupons' }),
  });
  const saving = created.loading || updated.loading;
  const percent = values.discountType === 'percent';
  const shownFieldErrors = Object.values(errors).filter(Boolean).length;

  const set = <K extends Field>(field: K, value: CouponFormValues[K]) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const showErrors = (next: Errors, message?: string) => {
    setErrors(next);
    setFormError(message);
    requestAnimationFrame(() =>
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    );
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const problems = validateCoupon(values, coupon?.usedCount ?? 0);
    const count = Object.keys(problems).length;
    if (count) {
      showErrors(problems, `Check ${pluralize(count, 'field')} marked below.`);
      return;
    }
    setFormError(undefined);
    const input = toCouponInput(values);
    try {
      if (coupon) {
        const { data } = await update({ variables: { id: coupon.id, input } });
        if (data) setValues(toCouponFormValues(toAdminCoupon(data.adminUpdateCoupon)));
        showToast({ message: `Changes to ${input.code} saved.` });
      } else {
        const { data } = await create({ variables: { input } });
        if (!data) return;
        showToast({
          message: `Coupon ${input.code} added. Customers can use it from its first day.`,
        });
        navigate(routes.adminCoupon(data.adminCreateCoupon.id), { replace: true });
      }
    } catch (err) {
      const fieldErrors = serverFieldErrors(err);
      if (fieldErrors) {
        const n = Object.keys(fieldErrors).length;
        showErrors(fieldErrors, `Check ${pluralize(n, 'field')} marked below.`);
      } else setFormError(apiErrorMessage(err, 'The coupon could not be saved. Please try again.'));
    }
  };

  // The summary only while a field still shows an error; other messages stay.
  const shownFormError =
    formError?.startsWith('Check ') && shownFieldErrors === 0 ? undefined : formError;

  return (
    <form ref={formRef} noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-6">
      <Section title="Code">
        <div className="grid gap-4 md:grid-cols-2">
          <TextInput
            label="Code"
            required
            maxLength={30}
            autoComplete="off"
            spellCheck={false}
            hint="3–30 letters, numbers, - or _. Saved in capitals; customers can type it in any case."
            value={values.code}
            error={errors.code}
            onChange={(e) => set('code', e.target.value.toUpperCase())}
          />
          <TextInput
            label="Description"
            maxLength={255}
            hint="Optional. Shown to customers when they apply the code, e.g. “₹100 off orders of ₹499 or more”."
            value={values.description}
            error={errors.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </div>
      </Section>

      <Section title="Discount">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-label text-fg-secondary">Type</legend>
          <div className="flex flex-wrap gap-6">
            {(
              [
                ['flat', 'Amount off (₹)'],
                ['percent', 'Percent off (%)'],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-10 items-center gap-3 text-body text-fg">
                <input
                  type="radio"
                  name={typeName}
                  value={value}
                  checked={values.discountType === value}
                  onChange={() => {
                    set('discountType', value);
                    setErrors((e) => ({ ...e, discountValue: undefined, maxDiscount: undefined }));
                  }}
                  className="h-5 w-5 accent-interactive"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 md:grid-cols-3">
          <TextInput
            label={percent ? 'Percent off' : 'Amount off (₹)'}
            required
            inputMode="decimal"
            hint={percent ? '1 to 100, e.g. 10 for 10% off.' : 'Taken off the subtotal, e.g. 100.'}
            value={values.discountValue}
            error={errors.discountValue}
            onChange={(e) => set('discountValue', e.target.value)}
          />
          {percent && (
            <TextInput
              label="Highest discount (₹)"
              inputMode="decimal"
              hint="Optional cap, e.g. 150. Empty: no cap."
              value={values.maxDiscount}
              error={errors.maxDiscount}
              onChange={(e) => set('maxDiscount', e.target.value)}
            />
          )}
          <TextInput
            label="Minimum order (₹)"
            inputMode="decimal"
            hint="Subtotal needed to use it. Empty: any order."
            value={values.minOrderAmount}
            error={errors.minOrderAmount}
            onChange={(e) => set('minOrderAmount', e.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Validity"
        description="Whole days in the store’s time zone: from the start of the first day to the end of the last day."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <TextInput
            label="First day"
            type="date"
            required
            value={values.validFrom}
            error={errors.validFrom}
            onChange={(e) => set('validFrom', e.target.value)}
          />
          <TextInput
            label="Last day"
            type="date"
            min={values.validFrom || undefined}
            hint="Optional. Empty: no end."
            value={values.validTo}
            error={errors.validTo}
            onChange={(e) => set('validTo', e.target.value)}
          />
        </div>
      </Section>

      <Section title="Limits" description="Uses count when an order with the coupon is paid.">
        <div className="grid gap-4 md:grid-cols-2">
          <TextInput
            label="Total uses"
            type="number"
            inputMode="numeric"
            min={Math.max(1, coupon?.usedCount ?? 0)}
            max={MAX_USES}
            step={1}
            hint={
              coupon
                ? `Optional. Empty: no limit. Used ${pluralize(coupon.usedCount, 'time')} so far.`
                : 'Optional. Empty: no limit.'
            }
            value={values.usageLimit}
            error={errors.usageLimit}
            onChange={(e) => set('usageLimit', e.target.value)}
          />
          <TextInput
            label="Uses per customer"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={MAX_PER_CUSTOMER}
            step={1}
            value={values.perUserLimit}
            error={errors.perUserLimit}
            onChange={(e) => set('perUserLimit', e.target.value)}
          />
        </div>
      </Section>

      <div className="flex flex-col gap-4 bg-layer p-4 md:p-6">
        {shownFormError && (
          <p
            role="alert"
            className="border-l-4 border-error bg-background px-4 py-3 text-body text-fg"
          >
            {shownFormError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={saving}>
            {coupon ? 'Save changes' : 'Add coupon'}
          </Button>
          <Link
            to={backTo}
            className="inline-flex min-h-12 items-center px-4 text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          >
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}

/** Back to the list with the filters it had (passed in the link's state). */
function useBackToList() {
  const location = useLocation();
  const listSearch = (location.state as { listSearch?: string } | null)?.listSearch ?? '';
  return `${routes.adminSection('coupons')}${listSearch}`;
}

function BackLink({ to }: Readonly<{ to: string }>) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 self-start text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
    >
      <ChevronLeftIcon size={16} />
      All coupons
    </Link>
  );
}

/** Add a coupon (T-11.11, FR-ADM-12). It is active at once, from its first day. */
export function AdminNewCouponPage() {
  const backTo = useBackToList();
  const initial: CouponFormValues = {
    code: '',
    description: '',
    discountType: 'flat',
    discountValue: '',
    maxDiscount: '',
    minOrderAmount: '',
    validFrom: today(),
    validTo: '',
    usageLimit: '',
    perUserLimit: '1',
  };
  return (
    <div className="flex flex-col gap-6">
      <BackLink to={backTo} />
      <AdminPageHeader
        title="Add coupon"
        description="Fields marked * are required. The coupon is active as soon as it is added."
      />
      <CouponForm initial={initial} backTo={backTo} />
    </div>
  );
}

/** Edit a coupon (T-11.11, FR-ADM-12), and deactivate or activate it (BR-10). */
export function AdminEditCouponPage() {
  const { couponId = '' } = useParams();
  const backTo = useBackToList();
  const { data, error, refetch } = useQuery(ADMIN_COUPON_QUERY, {
    variables: { id: couponId },
    fetchPolicy: 'cache-and-network',
  });

  // A malformed ID is answered with BAD_USER_INPUT: the same as "no such coupon" here.
  if (data?.adminCoupon === null || apiErrorCode(error) === 'BAD_USER_INPUT') {
    return (
      <div className="flex flex-col gap-4">
        <BackLink to={backTo} />
        <h1 className="text-heading-lg font-light text-fg">We couldn’t find that coupon.</h1>
        <p className="text-body text-fg-secondary">
          It may have been typed wrongly. Search for it in the coupon list.
        </p>
      </div>
    );
  }
  if (!data?.adminCoupon) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink to={backTo} />
        <QueryFallback label="the coupon" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const coupon = toAdminCoupon(data.adminCoupon);
  return (
    <div className="flex flex-col gap-6">
      <BackLink to={backTo} />
      <AdminPageHeader
        title={coupon.code}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={couponStatusLabel[coupon.status]}
              tone={couponStatusTone[coupon.status]}
            />
            <span>{couponStatusHint[coupon.status]}</span>
            <span>Used {pluralize(coupon.usedCount, 'time')}.</span>
          </span>
        }
        actions={<CouponActiveButton coupon={coupon} look="button" />}
      />
      <CouponForm
        key={coupon.id}
        coupon={coupon}
        initial={toCouponFormValues(coupon)}
        backTo={backTo}
      />
    </div>
  );
}
