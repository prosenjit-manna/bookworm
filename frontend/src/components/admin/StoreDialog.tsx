import { useMutation } from '@apollo/client/react';
import { useRef, useState } from 'react';
import {
  CREATE_STORE_MUTATION,
  STORE_NAME_MAX,
  UPDATE_STORE_MUTATION,
  evictStoreAdmin,
  type AdminStore,
} from '../../graphql/operations/adminStore';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { SLUG_PATTERN, slugify } from '../../utils/slug';
import { FormDialog, serverFieldErrors, useFocusFirstError, type Errors } from './FormDialog';
import { TextInput } from './FormFields';

const nameError = (name: string) => {
  if (!name.trim()) return 'Enter the name';
  if (name.trim().length > STORE_NAME_MAX) return `At most ${STORE_NAME_MAX} characters`;
  return undefined;
};
export const slugError = (slug: string) => {
  if (!slug) return 'Enter the slug';
  if (slug.length > STORE_NAME_MAX) return `At most ${STORE_NAME_MAX} characters`;
  if (!SLUG_PATTERN.test(slug)) return 'Use lower-case letters, numbers and dashes';
  return undefined;
};

interface StoreDialogProps {
  open: boolean;
  /** The store to edit; none to add one. */
  store?: Pick<AdminStore, 'id' | 'name' | 'slug' | 'isActive'>;
  onClose: () => void;
  /** After adding: the new store's ID. */
  onCreated?: (id: string) => void;
}

/** Add a store (name and slug), or edit one (also active). T-11.17, FR-STR-01 */
export function StoreDialog({ open, store, onClose, onCreated }: Readonly<StoreDialogProps>) {
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useFocusFirstError(formRef);
  const [name, setName] = useState(store?.name ?? '');
  const [slug, setSlug] = useState(store?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(store));
  const [isActive, setIsActive] = useState(store?.isActive ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [create, created] = useMutation(CREATE_STORE_MUTATION, { update: evictStoreAdmin });
  const [edit, edited] = useMutation(UPDATE_STORE_MUTATION, { update: evictStoreAdmin });
  const saving = created.loading || edited.loading;
  const shownSlug = slugEdited ? slug : slugify(name, { fallback: 'store', max: STORE_NAME_MAX });

  const clear = (field: string) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async () => {
    const next: Errors = { name: nameError(name), slug: slugError(shownSlug.trim()) };
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      setFormError(undefined);
      focusErrors();
      return;
    }
    const input = { name: name.trim(), slug: shownSlug.trim() };
    try {
      if (store) {
        await edit({ variables: { id: store.id, input: { ...input, isActive } } });
        showToast({ message: `Changes to “${input.name}” saved.` });
        onClose();
      } else {
        const { data } = await create({ variables: { input } });
        showToast({ message: `Store “${input.name}” added. Add its catalogs next.` });
        onClose();
        if (data) onCreated?.(data.createStore.id);
      }
    } catch (e) {
      const fieldErrors = serverFieldErrors(e);
      if (fieldErrors) {
        setErrors(fieldErrors);
        setFormError(undefined);
        focusErrors();
      } else setFormError(apiErrorMessage(e, 'The store could not be saved. Please try again.'));
    }
  };

  return (
    <FormDialog
      open={open}
      title={store ? 'Edit store' : 'Add store'}
      saveLabel={store ? 'Save changes' : 'Add store'}
      saving={saving}
      formError={formError}
      onSubmit={() => void submit()}
      onClose={onClose}
      formRef={formRef}
    >
      <TextInput
        label="Name"
        required
        maxLength={STORE_NAME_MAX}
        autoComplete="off"
        value={name}
        error={errors.name}
        hint={store ? 'Shown in the console’s top bar.' : undefined}
        onChange={(e) => {
          setName(e.target.value);
          clear('name');
        }}
      />
      <TextInput
        label="Slug"
        required
        maxLength={STORE_NAME_MAX}
        autoComplete="off"
        value={shownSlug}
        error={errors.slug}
        hint={store ? 'Unique, e.g. book-worm.' : 'Made from the name; edit it if you like.'}
        onChange={(e) => {
          setSlug(e.target.value);
          setSlugEdited(true);
          clear('slug');
        }}
      />
      {store && (
        <div className="flex flex-col gap-1">
          <label className="flex min-h-10 items-center gap-3 text-body text-fg">
            <input
              type="checkbox"
              checked={isActive}
              aria-invalid={errors.isActive ? true : undefined}
              aria-describedby={errors.isActive ? 'store-active-error' : undefined}
              onChange={(e) => {
                setIsActive(e.target.checked);
                clear('isActive');
              }}
              className="h-5 w-5 accent-interactive"
            />
            Active
          </label>
          {errors.isActive ? (
            <p id="store-active-error" className="text-label text-error">
              {errors.isActive}
            </p>
          ) : (
            <p className="text-label text-fg-secondary">
              An inactive store’s catalogs show no books in the shop and its policies are hidden.
            </p>
          )}
        </div>
      )}
    </FormDialog>
  );
}
