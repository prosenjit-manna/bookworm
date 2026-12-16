import type { Address } from '../types';

export type AddressErrors = Partial<Record<keyof Address, string>>;

/** One "@", a dot in the domain, no spaces. Written without a regex to avoid backtracking. */
const isEmail = (value: string) => {
  const at = value.indexOf('@');
  const dot = value.lastIndexOf('.');
  return (
    !/\s/.test(value) &&
    at > 0 &&
    at === value.lastIndexOf('@') &&
    dot > at + 1 &&
    dot < value.length - 1
  );
};

/** Required fields, e-mail format, 6-digit PIN, 10-digit phone. FR-CHK-05 */
export const validateAddress = (a: Address): AddressErrors => {
  const errors: AddressErrors = {};
  const required: (keyof Address)[] = [
    'firstName',
    'email',
    'phone',
    'line1',
    'city',
    'state',
    'pin',
    'country',
  ];
  for (const key of required) if (!a[key].trim()) errors[key] = 'Required';
  if (a.email && !isEmail(a.email)) errors.email = 'Enter a valid e-mail address';
  if (a.pin && !/^\d{6}$/.test(a.pin)) errors.pin = 'PIN must be 6 digits';
  if (a.phone && !/^\d{10}$/.test(a.phone.replace(/\s/g, '')))
    errors.phone = 'Phone must be 10 digits';
  return errors;
};

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export interface LoginFields {
  email: string;
  password: string;
}

/** Login form: e-mail format and password required. FR-MEM-01 */
export const validateLogin = (f: LoginFields): FieldErrors<LoginFields> => {
  const errors: FieldErrors<LoginFields> = {};
  if (!f.email.trim()) errors.email = 'Required';
  else if (!isEmail(f.email.trim())) errors.email = 'Enter a valid e-mail address';
  if (!f.password) errors.password = 'Required';
  return errors;
};

export interface RegisterFields {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export const PASSWORD_RULE = 'At least 8 characters, with a letter and a number';

/** Sign-up form. Phone is optional; password needs 8+ characters with a letter and a digit. */
export const validateRegister = (f: RegisterFields): FieldErrors<RegisterFields> => {
  const errors: FieldErrors<RegisterFields> = {};
  if (!f.firstName.trim()) errors.firstName = 'Required';
  if (!f.email.trim()) errors.email = 'Required';
  else if (!isEmail(f.email.trim())) errors.email = 'Enter a valid e-mail address';
  if (f.phone && !/^\d{10}$/.test(f.phone.replace(/\s/g, '')))
    errors.phone = 'Phone must be 10 digits';
  if (f.password.length < 8 || !/[a-z]/i.test(f.password) || !/\d/.test(f.password))
    errors.password = PASSWORD_RULE;
  if (f.confirmPassword !== f.password) errors.confirmPassword = 'Passwords do not match';
  return errors;
};

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;
