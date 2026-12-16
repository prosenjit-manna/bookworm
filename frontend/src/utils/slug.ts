// Slugs made in the admin forms, by the same rule as the API (adminBookService.slugify).

/** Lower-case letters, numbers and single dashes, e.g. "the-joy-of-minimalism". */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Lower-case words joined by dashes: "Café Society!" → "cafe-society". Empty until there is
 * text; the fallback (e.g. "book") for text with no Latin letters or digits.
 */
export function slugify(text: string, { fallback = 'book', max = 240 } = {}): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.slice(0, max).replace(/-+$/, '') || (text.trim() ? fallback : '');
}
