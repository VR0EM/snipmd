// The theme in use (SPEC §4), set on the top bar and the workspace; why not on the page is in
// ARCHITECTURE, Decisions. Reading and choosing themes is themes.ts, which loads on first use.
import { getView } from './editor/registry';
import { scheduleSessionSave } from './session';
import type { Theme } from './types';

let current: Theme | null = null;
let parts: HTMLElement[] = [];
let dark: MediaQueryList;

export const currentTheme = (): Theme | null => current;

function apply(): void {
  const tokens = current ? Object.entries(dark.matches ? current.dark : current.light) : [];
  for (const el of parts) {
    for (const name of [...el.style]) el.style.removeProperty(name);
    for (const [name, value] of tokens) el.style.setProperty(name, value);
  }
  getView()?.requestMeasure(); // another font or text size moves the lines
}

/** Wired once from app.ts, with the session's theme: it shows before the first note does. */
export function initTheme(elements: HTMLElement[], theme: Theme | null): void {
  parts = elements;
  current = theme;
  dark = matchMedia('(prefers-color-scheme: dark)');
  dark.addEventListener('change', apply);
  apply();
}

export function setTheme(theme: Theme | null): void {
  current = theme;
  apply();
  scheduleSessionSave({ immediate: true });
}
