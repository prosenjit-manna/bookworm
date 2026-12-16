// Static uploads (book covers, writer photos) live in backend/uploads and are served
// at /uploads. The database stores the path (/uploads/covers/x.jpg); the API returns a
// full URL on this server, so any client can load the image. New images come in through
// POST /uploads (routes/uploads.ts, T-11.6).

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';

/** URL path the files are served under. */
export const UPLOADS_ROUTE = '/uploads';

/** backend/uploads (same relative path from src/utils with tsx and dist/utils after a build). */
export const UPLOADS_DIR = fileURLToPath(new URL('../../uploads/', import.meta.url));

/** What an image is for, and the folder it is stored in (`?kind=` of POST /uploads). */
export const UPLOAD_FOLDERS = { cover: 'covers', author: 'authors' } as const;
export type UploadKind = keyof typeof UPLOAD_FOLDERS;

/** Full URL for a stored upload path; other values (e.g. an external URL) pass through. */
export function uploadUrl(path: string): string;
export function uploadUrl(path: string | null | undefined): string | null;
export function uploadUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return path.startsWith(`${UPLOADS_ROUTE}/`) ? `${env.BACKEND_PUBLIC_URL}${path}` : path;
}

/** A file name in one upload folder: no slashes, so it cannot leave the folder. */
const FILE_NAME = String.raw`[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.(?:jpe?g|png|webp)`;

/**
 * The stored path for an image a form sends back: the `path` from POST /uploads, or the
 * full URL the API gave for the current image (so an unchanged cover can be sent as is).
 * Null when it is not an image in this kind's folder.
 */
export function toUploadPath(value: string, kind: UploadKind): string | null {
  const text = value.trim();
  const path = text.startsWith(`${env.BACKEND_PUBLIC_URL}${UPLOADS_ROUTE}/`)
    ? text.slice(env.BACKEND_PUBLIC_URL.length)
    : text;
  const pattern = new RegExp(`^${UPLOADS_ROUTE}/${UPLOAD_FOLDERS[kind]}/${FILE_NAME}$`, 'i');
  return pattern.test(path) ? path : null;
}

/** True when a stored path (from toUploadPath) points at a file in backend/uploads. */
export function uploadExists(path: string): boolean {
  return existsSync(join(UPLOADS_DIR, path.slice(UPLOADS_ROUTE.length + 1)));
}
