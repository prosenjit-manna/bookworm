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
import { hasErrors, validateLogin, type FieldErrors, type LoginFields } from '../utils/validation';

export interface AuthLocationState {
  /** Page to return to after login. */
  from?: string;
}

/** Login with e-mail and password; guests can keep browsing. FR-MEM-01..04 */
export function LoginPage() {
  const { login, status } = useAuth();
  const { allowRegistration } = useStoreConfig();
  const navigate = useNavigate();
  const state = useLocation().state as AuthLocationState | null;
  const from = state?.from ?? routes.home;
  const [fields, setFields] = useState<LoginFields>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<LoginFields>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'authenticated') return <Navigate to={from} replace />;

  const set = (key: keyof LoginFields) => (e: { target: { value: string } }) => {
    setFields((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateLogin(fields);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    setBusy(true);
    const failure = await login(fields.email, fields.password);
    setBusy(false);
    if (failure) setFormError(failure);
    else void navigate(from, { replace: true });
  };

  return (
    <AuthLayout
      title="Log in to Book Worm"
      footer={
        allowRegistration && (
          <>
            New to Book Worm?{' '}
            <TextLink to={routes.register} state={state}>
              Create an account
            </TextLink>
          </>
        )
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-6 bg-layer p-6">
        <TextField
          label="E-mail"
          type="email"
          autoComplete="email"
          value={fields.email}
          onChange={set('email')}
          error={errors.email}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={fields.password}
          onChange={set('password')}
          error={errors.password}
        />
        <p role="alert" className="min-h-5 text-label text-error">
          {formError}
        </p>
        <Button type="submit" loading={busy} icon={<ArrowRightIcon size={16} />}>
          Log in
        </Button>
      </form>
      {import.meta.env.DEV && (
        <p className="text-label text-fg-placeholder">
          Mock API demo user: john.smith@bookworm.local (password: SEED_CUSTOMER_PASSWORD in .env)
        </p>
      )}
    </AuthLayout>
  );
}
