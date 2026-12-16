// Admin image upload (T-11.6, FR-ADM-08): POST /uploads?kind=cover|author with the admin
// token. XMLHttpRequest instead of fetch, because only it reports upload progress.

import { GRAPHQL_URL } from '../graphql/client';
import { AUTH_EXPIRED_EVENT, clearToken, getToken } from './authToken';

export type UploadKind = 'cover' | 'author';

export interface UploadedImage {
  /** Stored path, e.g. /uploads/covers/<uuid>.jpg: what the book or writer form saves. */
  path: string;
  /** Full URL for the preview. */
  url: string;
}

/** Same rules as the server: JPEG, PNG or WebP of at most 2 MB. */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Next to the GraphQL endpoint: /graphql → /uploads, http://api/graphql → http://api/uploads. */
export const UPLOAD_URL = GRAPHQL_URL.replace(/\/graphql\/?$/, '/uploads');

/** The browser's quick check before uploading; the server checks the content again. */
export function imageFileError(file: File): string | undefined {
  if (!IMAGE_TYPES.includes(file.type))
    return 'Choose a JPEG, PNG or WebP image (.jpg, .png or .webp).';
  if (file.size > MAX_IMAGE_BYTES) return 'The image is larger than 2 MB. Choose a smaller file.';
  if (file.size === 0) return 'The file is empty.';
  return undefined;
}

export class UploadError extends Error {}

/**
 * Uploads one image and reports progress (0–100). Rejects with UploadError carrying the
 * server's message (e.g. "The image is larger than 2 MB.") or a connection message.
 */
export function uploadImage(
  file: File,
  kind: UploadKind,
  { onProgress, signal }: { onProgress?: (percent: number) => void; signal?: AbortSignal } = {},
): Promise<UploadedImage> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${UPLOAD_URL}?kind=${kind}`);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.responseType = 'json';

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const body = xhr.response as (UploadedImage & { errors?: { message: string }[] }) | null;
      if (xhr.status === 201 && body?.path) {
        resolve({ path: body.path, url: body.url });
        return;
      }
      if (xhr.status === 401 && token) {
        // The session ended: log out, like the GraphQL error link does.
        clearToken();
        globalThis.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      }
      reject(
        new UploadError(
          body?.errors?.[0]?.message ?? 'The image could not be uploaded. Please try again.',
        ),
      );
    };
    xhr.onerror = () => reject(new UploadError('Cannot reach the server. Please try again.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });

    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}
