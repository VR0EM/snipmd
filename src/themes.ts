// Themes (SPEC §4): reads the theme folders, checks every value and fills the list of themes. Loaded
// when the list opens, and once the window is idle when a theme is on. docs/themes.md has the format.
import { showMenu, type MenuRow } from './commandMenu';
import { errorText, showError } from './infobar';
import { listPlugins, openPluginsFolder } from './ipc';
import { currentTheme, setTheme } from './theme';
import type { PluginFiles, Theme } from './types';

interface Kind {
  valid: (value: string) => boolean;
  /** Finishes "--bg must be …". */
  form: string;
}

const COLOUR: Kind = {
  valid: (v) => /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(v),
  form: 'a hex colour, such as #1f2933 or #1f293380'
};
const FAMILY = /^\s*(?:(['"])[\p{L}\p{N} _-]+\1|[\p{L}_-][\p{L}\p{N} _-]*)\s*$/u;
const FONTS: Kind = {
  valid: (v) => v.split(',').every((family) => FAMILY.test(family)),
  form: "font names with commas between them, such as 'Cascadia Mono', monospace"
};
const SIZE: Kind = {
  valid: (v) => /^\d\d(?:\.\d+)?px$/.test(v) && parseFloat(v) <= 40,
  form: 'a size from 10px to 40px'
};

/** What a theme can set. Not in it: the info bar's colours, Snip's, and the measures of the layout. */
export const TOKENS: ReadonlyMap<string, Kind> = new Map([
  ...['--font-ui', '--font-display', '--font-mono'].map((name) => [name, FONTS] as const),
  ...['--fs-body', '--fs-code'].map((name) => [name, SIZE] as const),
  ...[
    '--bg', '--chrome', '--hover', '--pressed', '--line', '--line-strong', '--control',
    '--text', '--text-strong', '--text-muted', '--syntax', '--accent', '--link', '--code', '--code-bg',
    '--selection', '--focus', '--match', '--match-current',
    '--tok-keyword', '--tok-string', '--tok-comment', '--tok-number', '--tok-type'
  ].map((name) => [name, COLOUR] as const)
]);

/** A theme folder as the list shows it: usable, or with the reason why not. */
export type Choice = { name: string; folder: string } & ({ theme: Theme } | { problem: string });

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function parse(text: string | null, file: string): Record<string, unknown> {
  if (text === null) throw new Error(`${file} is missing, larger than 64 kB or not a text file`);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error(`${file} is not valid JSON (${errorText(err)})`);
  }
  if (!isObject(data)) throw new Error(`${file} must hold { … }`);
  return data;
}

function tokens(raw: unknown, mode: string): Record<string, string> {
  if (raw === undefined) return {};
  if (!isObject(raw)) throw new Error(`theme.json: "${mode}" must hold { … }`);
  for (const [name, value] of Object.entries(raw)) {
    const kind = TOKENS.get(name);
    if (!kind) throw new Error(`theme.json: a theme cannot set ${name}`);
    if (typeof value !== 'string' || !kind.valid(value)) throw new Error(`theme.json: ${name} in "${mode}" must be ${kind.form}`);
  }
  return raw as Record<string, string>;
}

export function readChoice({ folder, manifest, theme }: PluginFiles): Choice {
  let name = folder;
  try {
    const m = parse(manifest, 'manifest.json');
    if (typeof m.name === 'string' && m.name.trim()) name = m.name.trim().slice(0, 60);
    if (m.apiVersion !== 0) throw new Error('manifest.json: this version of SnipMD reads "apiVersion": 0');
    if (m.id !== folder || !/^[a-z\d-]{1,40}$/.test(folder)) {
      throw new Error(`manifest.json: "id" must be the name of the folder (${folder}), in a-z, 0-9 and -`);
    }
    if (m.theme !== 'theme.json') throw new Error('manifest.json: "theme" must be "theme.json"');
    const { light, dark, ...rest } = parse(theme, 'theme.json');
    const [other] = Object.keys(rest);
    if (other !== undefined) throw new Error(`theme.json holds "light" and "dark", not "${other}"`);
    return { name, folder, theme: { id: folder, light: tokens(light, 'light'), dark: tokens(dark, 'dark') } };
  } catch (err) {
    return { name, folder, problem: errorText(err) };
  }
}

/** Null when the folder cannot be read, which is reported here. */
const readFolders = (): Promise<PluginFiles[] | null> =>
  listPlugins().catch((err) => {
    showError('read the themes', err);
    return null;
  });

const report = (name: string, problem: string) => showError(`use the theme ${name}`, problem);

export async function openThemes(): Promise<void> {
  const folders = await readFolders();
  if (!folders) return;
  // By folder name, with those that cannot be used last.
  const choices = folders.map(readChoice).sort((a, b) => Number('problem' in a) - Number('problem' in b));
  showMenu('Theme', 'Choose a theme', [
    { title: 'Default', checked: () => !currentTheme(), run: () => setTheme(null) },
    ...choices.map((c): MenuRow =>
      'theme' in c
        ? { title: c.name, checked: () => currentTheme()?.id === c.folder, run: () => setTheme(c.theme) }
        : { title: `${c.name} (cannot be used)`, run: () => report(c.name, c.problem) }
    ),
    { title: 'Open Themes Folder', run: () => openPluginsFolder().catch((err) => showError('open the themes folder', err)) }
  ]);
}

/** The theme in use, read again from its folder: it may have been edited since the last start. */
export async function refreshTheme(): Promise<void> {
  const known = currentTheme();
  const folders = await readFolders();
  if (!folders || currentTheme() !== known) return; // another one was chosen meanwhile
  const files = folders.find((f) => f.folder === known?.id);
  const choice = files && readChoice(files);
  if (choice && 'problem' in choice) report(choice.name, choice.problem);
  else setTheme(choice?.theme ?? null);
}
