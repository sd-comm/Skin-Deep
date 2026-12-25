// The mosques the tools know about. Every command takes SITE=<id> (default jama-masjid). after-hours is the hall itself in its ?look=hours dress, whitechapel the streets outside its windows.
import { fileURLToPath } from 'node:url';
export const SITE = process.env.SITE || 'jama-masjid';
export const LOAD = { 'jama-masjid': () => import('./jama-masjid.mjs'), 'sultan-mosque': () => import('./sultan-mosque.mjs'), 'after-hours': () => import('./after-hours.mjs'), whitechapel: () => import('./whitechapel.mjs') };
export const outDir = fileURLToPath(new URL(`../../public/mosques/${SITE}/`, import.meta.url));
