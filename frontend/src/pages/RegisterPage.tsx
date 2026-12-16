import { useState, type SubmitEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '../components/auth/AuthLayout';
import { Button } from '../components/ui/Button';
import { ArrowRightIcon } from '../components/ui/icons';
import { TextField } from '../components/ui/TextField';
import { TextLink } from '../components/ui/TextLink';
import { useAuth } from '../hooks/useAuth';
import { useStoreConfig } from '../hooks/useStoreConfig';
import { routes } from '../utils/routes';
import {
  hasErrors,
  PASSWORD_RULE,
  validateRegister,
  type FieldErrors,
  type RegisterFields,
} from '../utils/validation';
import type { AuthLocationState } from './LoginPage';

const empty: RegisterFields = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

/** Sign-up (on when storeConfig.allowRegistration, BRD Q-05). FR-MEM-01 */
export function RegisterPage() {
  const { register, status } = useAuth();
  const { allowRegistration, defaultPhoneCode } = useStoreConfig();
  const navigate = useNavigate();
  const state = useLocation().state as AuthLocationState | null;
  const from = state?.from ?? routes.home;
  const [fields, setFields] = useState<RegisterFields>(empty);
  const [errors, setErrors] = useState<FieldErrors<RegisterFields>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'authenticated') return <Navigate to={from} replace />;
  if (!allowRegistration) return <Navigate to={routes.login} replace state={state} />;

  const field = (key: keyof RegisterFields) => ({
    value: fields[key],
    error: errors[key],
    onChange: (e: { target: { value: string } }) => {
      setFields((f) => ({ ...f, [key]: e.target.value }));
      setErrors((er) => ({ ...er, [key]: undefined }));
    },
  });

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateRegister(fields);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    setBusy(true);
    const failure = await register({
      email: fields.email,
      password: fields.password,
      firstName: fields.firstName.trim(),
      lastName: fields.lastName.trim() || undefined,
      phoneCode: fields.phone ? defaultPhoneCode : undefined,
      phone: fields.phone.replace(/\s/g, '') || undefined,
    });
    setBusy(false);
    if (failure) setFormError(failure);
    else void navigate(from, { replace: true });
  };

  return (
    <AuthLayout
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <TextLink to={routes.login} state={state}>
            Log in
          </TextLink>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-6 bg-layer p-6">
        <div className="grid gap-6 sm:grid-cols-2">
          <TextField label="First name" autoComplete="given-name" {...field('firstName')} />
          <TextField
            label="Last name (optional)"
            autoComplete="family-name"
            {...field('lastName')}
          />
        </div>
        <TextField label="E-mail" type="email" autoComplete="email" {...field('email')} />
        <TextField
          label={`Phone (optional, ${defaultPhoneCode})`}
          inputMode="tel"
          autoComplete="tel-national"
          {...field('phone')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder={PASSWORD_RULE}
          {...field('password')}
        />
        <TextField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          {...field('confirmPassword')}
        />
        <p role="alert" className="min-h-5 text-label text-error">
          {formError}
        </p>
        <Button type="submit" loading={busy} icon={<ArrowRightIcon size={16} />}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
