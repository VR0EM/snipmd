// WCAG AA for every colour pair the app uses for text and for controls, in light and dark, and for the
// example themes in docs/themes/. Reads the tokens straight from main.css and theme.json, so a palette
// change that breaks contrast fails here.
import { describe, expect, it } from 'vitest';
import css from './main.css?raw';
import { TOKENS } from '../themes';
import type { Theme } from '../types';

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)) out[m[1]] = m[2];
  return out;
}
const root = css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme: dark)'));
const light = tokens(root);
const darkBlock = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'));
const dark = { ...light, ...tokens(darkBlock.slice(0, darkBlock.indexOf('\n}\n'))) };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum]. 4.5: text. 3: large text, icons, focus rings, control borders,
// and the dimmed Markdown marks, which repeat what the styling already shows (WCAG 1.4.11 / 1.4.3).
const PAIRS: [string, string, number][] = [
  ['text', 'bg', 4.5], ['text-strong', 'bg', 4.5], ['text-muted', 'bg', 4.5], ['text', 'chrome', 4.5],
  ['text-muted', 'chrome', 4.5], ['text', 'control', 4.5], ['text-muted', 'control', 4.5],
  ['link', 'bg', 4.5], ['code', 'bg', 4.5], ['on-accent', 'accent', 4.5], ['on-accent', 'accent-hover', 4.5],
  ['text', 'info-bg', 4.5], ['text', 'warn-bg', 4.5], ['text', 'error-bg', 4.5],
  ['text-muted', 'info-bg', 4.5], ['text-muted', 'warn-bg', 4.5], ['text-muted', 'error-bg', 4.5],
  ['error-fg', 'bg', 4.5], ['text', 'match', 4.5], ['text', 'match-current', 4.5], ['syntax', 'bg', 3], ['accent', 'bg', 3],
  ['info-fg', 'info-bg', 3], ['warn-fg', 'warn-bg', 3], ['error-fg', 'error-bg', 3],
  ['focus', 'bg', 3], ['focus', 'chrome', 3], ['focus', 'info-bg', 3], ['focus', 'warn-bg', 3], ['focus', 'error-bg', 3],
  ['tok-keyword', 'bg', 4.5], ['tok-string', 'bg', 4.5], ['tok-comment', 'bg', 4.5], ['tok-number', 'bg', 4.5], ['tok-type', 'bg', 4.5],
  ['pet-body', 'chrome', 3], ['pet-claw', 'chrome', 3], ['pet-eye', 'pet-body', 3], ['pet-pupil', 'pet-eye', 3]
];

/** A theme does not reach the info bar, so its pairs stay those of the app. */
const onPage = PAIRS.filter(([, bg]) => TOKENS.has(`--${bg}`));
const examples = Object.entries(import.meta.glob<Theme>('../../docs/themes/*/theme.json', { eager: true, import: 'default' })).flatMap(
  ([path, theme]) => {
    const name = path.split('/').at(-2)!;
    return [[`${name} light`, { ...light, ...theme.light }, onPage], [`${name} dark`, { ...dark, ...theme.dark }, onPage]] as const;
  }
);

it('finds the example themes', () => expect(examples.length).toBeGreaterThan(0));

describe.each([['light', light, PAIRS], ['dark', dark, PAIRS], ...examples] as const)('%s', (_name, t, pairs) => {
  it.each(pairs)('%s on %s ≥ %s:1', (fg, bg, min) => {
    const [front, back] = [t[`--${fg}`], t[`--${bg}`]];
    expect(front, fg).toBeDefined();
    expect(back, bg).toBeDefined();
    expect(ratio(front, back)).toBeGreaterThanOrEqual(min);
  });
});

it('every colour, font and text size is either for themes or left out on purpose', () => {
  const keep = [
    '--fs-caption', '--fs-ui', // the bars' own measures
    '--accent-hover', '--on-accent', // only on the info bar's main button
    '--info-bg', '--info-fg', '--warn-bg', '--warn-fg', '--error-bg', '--error-fg', '--danger',
    '--pet-body', '--pet-claw', '--pet-eye', '--pet-pupil', '--img-shadow'
  ];
  const layout = /^--(s\d|r-|t-|bar-h|ease)/; // space, radius and motion are never a theme's
  const names = [...root.matchAll(/^ {2}(--[\w-]+):/gm)].map((x) => x[1]).filter((name) => !layout.test(name));
  expect([...TOKENS.keys(), ...keep].sort()).toEqual(names.sort());
});
