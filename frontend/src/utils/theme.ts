// Colour theme: dark by default (wireframes), light as an option. NFR-03
// The tokens in design/tokens/theme.css switch on <html data-theme="...">.

export type Theme = 'dark' | 'light';

const THEME_KEY = 'bookworm.theme';

export const getStoredTheme = (): Theme =>
  localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';

export const applyTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
};
