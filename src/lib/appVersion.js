/**
 * App version and latest push timestamp.
 * Injected at build time by Vite from git commit metadata on each push / Vercel build.
 */
export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__
    ? __APP_VERSION__
    : '0.1.25';

export const PUSH_DATE_TIME =
  typeof __PUSH_DATE_TIME__ !== 'undefined' && __PUSH_DATE_TIME__
    ? __PUSH_DATE_TIME__
    : '14 Nov 2026, 12:56 AM';

