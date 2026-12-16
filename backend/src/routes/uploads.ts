// POST /uploads?kind=cover|author (T-11.6, FR-ADM-08): admins upload a book cover or a
// writer photo. REST instead of GraphQL, because GraphQL file uploads need extra CSRF
// handling (tracker, Phase 11 decisions).
//
// - Admin token only: guests get 401, customers 403 (checked before the body is read).
// - multipart/form-data with one file in the field "file".
// - JPEG, PNG or WebP up to 2 MB. The type comes from the file's first bytes, not from its
//   name or the browser's MIME type, so a renamed text file is refused.
// - Saved as backend/uploads/<covers|authors>/<random UUID>.<jpg|png|webp>; answers 201
//   { path, url }. Nothing else changes: a book or writer gets the image only when its
//   form is saved with the path, so the old image stays until then.
// - Errors use the same JSON shape as the API: { errors: [{ message, extensions: { code } }] }.

import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import cors from 'cors';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { env } from '../config/env.js';
import { userFromRequest } from '../graphql/context.js';
import {
  UPLOAD_FOLDERS,
  UPLOADS_DIR,
  UPLOADS_ROUTE,
  uploadUrl,
  type UploadKind,
} from '../utils/uploads.js';

/** Largest image accepted (FR-ADM-08). */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
/** Room for the multipart boundary and part headers around the file. */
const MAX_BODY_BYTES = MAX_IMAGE_BYTES + 64 * 1024;
const FILE_FIELD = 'file';

const TOO_LARGE = 'The image is larger than 2 MB. Choose a smaller file.';
const WRONG_TYPE = 'The file is not a JPEG, PNG or WebP image. Choose a .jpg, .png or .webp file.';
const NO_FILE = 'Send one image as multipart/form-data in a field named "file".';

type ImageExt = 'jpg' | 'png' | 'webp';

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/** The image type from the file's first bytes (magic numbers), or null. */
export function sniffImage(bytes: Uint8Array): ImageExt | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  // RIFF <size> WEBP VP8(space|L|X)
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBPVP8'), 8)) return 'webp';
  return null;
}

/** A name that says it is something else (e.g. .gif, .pdf) is refused even if it sniffs. */
const ALLOWED_NAME = /\.(jpe?g|png|webp)$/i;
const HAS_EXTENSION = /\.[^./\\]+$/;

function fail(res: Response, status: 400 | 401 | 403, code: string, message: string) {
  res.status(status).json({ errors: [{ message, extensions: { code } }] });
}

/** Reads the body up to `limit` bytes; 'too_large' as soon as it is longer (rest discarded). */
function readBody(req: Request, limit: number): Promise<Buffer | 'too_large'> {
  if (Number(req.get('content-length')) > limit) return Promise.resolve('too_large');
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return; // over the limit: keep reading, but drop the data
      size += chunk.length;
      if (size > limit) {
        settled = true;
        resolve('too_large');
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      if (!settled) resolve(Buffer.concat(chunks));
    });
    req.on('error', (error) => {
      if (!settled) reject(error);
    });
  });
}

const isKind = (value: unknown): value is UploadKind =>
  typeof value === 'string' && Object.hasOwn(UPLOAD_FOLDERS, value);

const upload: RequestHandler = async (req, res) => {
  const user = await userFromRequest(req);
  if (!user) return fail(res, 401, 'UNAUTHENTICATED', 'Please log in to continue.');
  const logFields: Record<string, unknown> = { user: user.id };
  res.locals.logFields = logFields; // written to the request log line
  if (user.role !== 'admin') return fail(res, 403, 'FORBIDDEN', 'You do not have access to this.');

  const kind = req.query.kind;
  if (!isKind(kind))
    return fail(res, 400, 'BAD_USER_INPUT', 'Add ?kind=cover or ?kind=author to the URL.');
  const contentType = req.get('content-type') ?? '';
  if (!/^multipart\/form-data\s*;/i.test(contentType))
    return fail(res, 400, 'BAD_USER_INPUT', NO_FILE);

  const body = await readBody(req, MAX_BODY_BYTES);
  if (body === 'too_large') {
    res.set('Connection', 'close');
    return fail(res, 400, 'BAD_USER_INPUT', TOO_LARGE);
  }

  // Node's built-in multipart parser (undici), so no extra package is needed.
  let form: FormData;
  try {
    form = await new Response(body, { headers: { 'content-type': contentType } }).formData();
  } catch {
    return fail(res, 400, 'BAD_USER_INPUT', NO_FILE);
  }
  const files = form.getAll(FILE_FIELD).filter((v): v is File => typeof v !== 'string');
  if (files.length !== 1) return fail(res, 400, 'BAD_USER_INPUT', NO_FILE);
  const [file] = files;

  if (file.size === 0) return fail(res, 400, 'BAD_USER_INPUT', 'The file is empty.');
  if (file.size > MAX_IMAGE_BYTES) return fail(res, 400, 'BAD_USER_INPUT', TOO_LARGE);
  if (HAS_EXTENSION.test(file.name) && !ALLOWED_NAME.test(file.name))
    return fail(res, 400, 'BAD_USER_INPUT', WRONG_TYPE);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffImage(bytes);
  if (!ext) return fail(res, 400, 'BAD_USER_INPUT', WRONG_TYPE);

  // A random name: nothing from the user ends up in the path, and names never clash.
  const folder = UPLOAD_FOLDERS[kind];
  const name = `${randomUUID()}.${ext}`;
  await mkdir(join(UPLOADS_DIR, folder), { recursive: true });
  await writeFile(join(UPLOADS_DIR, folder, name), bytes, { flag: 'wx' });

  const path = `${UPLOADS_ROUTE}/${folder}/${name}`;
  Object.assign(logFields, { kind, bytes: file.size });
  res.status(201).json({ path, url: uploadUrl(path) });
};

/** Mounted at /uploads after the static file handler (which only answers GET and HEAD). */
export function uploadRouter() {
  const router = Router();
  router.use(cors({ origin: env.CORS_ORIGIN, methods: ['POST'] }));
  router.post('/', upload);
  return router;
}
