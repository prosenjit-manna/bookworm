// JWT storage for the auth link. Kept outside React so Apollo links can read it.
// Note: localStorage is readable by any script on the page, so the app must stay
// free of XSS (no dangerouslySetInnerHTML, strict CSP in production).

const TOKEN_KEY = 'bookworm.token';

/** Fired when the API rejects the stored token; AuthProvider logs the user out. */
export const AUTH_EXPIRED_EVENT = 'bookworm:auth-expired';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);
