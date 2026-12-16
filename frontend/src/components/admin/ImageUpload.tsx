import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { Button } from '../ui/Button';
import { CloseIcon, UploadIcon } from '../ui/icons';
import {
  IMAGE_TYPES,
  imageFileError,
  uploadImage,
  type UploadedImage,
  type UploadKind,
} from '../../utils/uploadImage';

/** An image a form will save: `path` goes to the API, `url` is for the preview. */
export type ImageValue = UploadedImage;

interface ImageUploadProps {
  label: string;
  /** cover: book covers (2:3); author: writer photos (square). */
  kind: UploadKind;
  /** The image the form will save; null when there is none. */
  value: ImageValue | null;
  /** The image saved now (edit forms). Offered back with "Keep the current image". */
  saved?: ImageValue | null;
  onChange: (value: ImageValue | null) => void;
  /** True while a file is uploading, so the form can wait before saving. */
  onBusyChange?: (busy: boolean) => void;
  required?: boolean;
  /** Offer "Remove" (optional images such as the back cover). */
  removable?: boolean;
  hint?: string;
  /** Error from the form, e.g. "Upload a front cover". */
  error?: string;
  className?: string;
}

/**
 * Image field for the admin forms (T-11.6, FR-ADM-08): pick or drop a JPEG, PNG or WebP of
 * at most 2 MB. It shows a preview and an upload progress bar, then hands the uploaded
 * path to the form. Only the upload happens here: the book or writer keeps its old image
 * until the form is saved, and "Keep the current image" undoes the choice.
 */
export function ImageUpload({
  label,
  kind,
  value,
  saved = null,
  onChange,
  onBusyChange,
  required = false,
  removable = false,
  hint,
  error,
  className = '',
}: Readonly<ImageUploadProps>) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string>();
  const [status, setStatus] = useState('');
  const [dragging, setDragging] = useState(false);
  const [broken, setBroken] = useState(false);

  // Stop an upload when the form closes; free the local preview's memory.
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(
    () => () => (localPreview ? URL.revokeObjectURL(localPreview) : undefined),
    [localPreview],
  );

  const uploading = progress !== null;
  const shown = localPreview ?? value?.url ?? null;
  const changed = saved !== null && value?.path !== saved.path;
  const shownError = uploadError ?? error;

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [shownError ? errorId : '', hintId].filter(Boolean).join(' ');

  const choose = async (file: File) => {
    const problem = imageFileError(file);
    if (problem) {
      setUploadError(problem);
      setStatus('');
      return;
    }
    setUploadError(undefined);
    setBroken(false);
    setLocalPreview(URL.createObjectURL(file));
    setProgress(0);
    setStatus(`Uploading ${file.name}…`);
    onBusyChange?.(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const uploaded = await uploadImage(file, kind, {
        onProgress: setProgress,
        signal: controller.signal,
      });
      onChange(uploaded);
      setStatus(
        saved
          ? `${file.name} uploaded. It replaces the current image when you save.`
          : `${file.name} uploaded.`,
      );
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setStatus('Upload cancelled.');
      else {
        setUploadError(e instanceof Error ? e.message : 'The image could not be uploaded.');
        setStatus('');
      }
    } finally {
      abortRef.current = null;
      setProgress(null);
      setLocalPreview(null);
      onBusyChange?.(false);
    }
  };

  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file) void choose(file);
    if (inputRef.current) inputRef.current.value = ''; // the same file can be picked again
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!uploading) pick(e.dataTransfer.files);
  };

  const shape = kind === 'cover' ? 'aspect-[2/3] w-28' : 'aspect-square w-28';
  let border = 'border-line-strong';
  if (shownError) border = 'border-error';
  if (dragging) border = 'border-2 border-focus';

  return (
    <fieldset
      className={`flex min-w-0 flex-col gap-2 ${className}`}
      aria-describedby={describedBy}
      data-invalid={shownError ? 'true' : undefined}
    >
      <legend className="mb-2 text-label text-fg-secondary">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-error">
            *
          </span>
        )}
      </legend>

      <div className="flex flex-wrap items-start gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`relative flex shrink-0 items-center justify-center overflow-hidden border bg-field ${shape} ${border}`}
        >
          {shown && !broken ? (
            <img
              src={shown}
              alt={`${label} preview`}
              onError={() => setBroken(true)}
              className={`h-full w-full object-cover ${uploading ? 'opacity-60' : ''}`}
            />
          ) : (
            <span className="p-2 text-center text-label text-fg-placeholder">
              {broken ? 'Preview not available' : 'No image. Drop one here.'}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={IMAGE_TYPES.join(',')}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => pick(e.target.files)}
          />
          {uploading ? (
            <>
              <progress
                max={100}
                value={progress}
                aria-label={`Uploading ${label.toLowerCase()}`}
                className="h-2 w-48 max-w-full accent-interactive"
              />
              <span className="text-label text-fg-secondary" aria-hidden="true">
                {progress}%
              </span>
              <Button variant="secondary" onClick={() => abortRef.current?.abort()}>
                Cancel upload
              </Button>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                icon={<UploadIcon size={16} />}
                aria-describedby={describedBy}
                onClick={() => inputRef.current?.click()}
              >
                {value ? 'Replace image' : 'Choose image'}
                <span className="sr-only"> for {label.toLowerCase()}</span>
              </Button>
              {removable && value && (
                <Button
                  variant="secondary"
                  icon={<CloseIcon size={16} />}
                  onClick={() => {
                    onChange(null);
                    setUploadError(undefined);
                    setStatus(`${label} removed.`);
                  }}
                >
                  Remove
                  <span className="sr-only"> {label.toLowerCase()}</span>
                </Button>
              )}
            </div>
          )}
          {changed && !uploading && (
            <p className="text-label text-fg">
              {value ? 'New image' : 'Image removed'}: the current image stays until you save.{' '}
              <button
                type="button"
                onClick={() => {
                  onChange(saved);
                  setUploadError(undefined);
                  setStatus('Back to the current image.');
                }}
                className="text-link underline underline-offset-2 hover:text-link-hover focus-visible:outline-2 focus-visible:outline-focus"
              >
                Keep the current image
              </button>
            </p>
          )}
        </div>
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>
      {shownError && (
        <p id={errorId} className="text-label text-error">
          {shownError}
        </p>
      )}
      <p id={hintId} className="text-label text-fg-placeholder">
        {hint ?? 'JPEG, PNG or WebP, at most 2 MB.'}
      </p>
    </fieldset>
  );
}
