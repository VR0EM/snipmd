import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginFiles, Theme } from './types';

vi.mock('./ipc', () => ({ listPlugins: vi.fn(), openPluginsFolder: vi.fn(async () => {}) }));
vi.mock('./session', () => ({ scheduleSessionSave: vi.fn() }));

import guide from '../docs/themes.md?raw';
import { toggleCommandMenu } from './commandMenu';
import { mountInfobar } from './infobar';
import { listPlugins, openPluginsFolder } from './ipc';
import { currentTheme, initTheme, setTheme } from './theme';
import { openThemes, readChoice, refreshTheme, TOKENS } from './themes';

const manifest = (id: string, more: object = {}) => JSON.stringify({ apiVersion: 0, id, name: id.toUpperCase(), version: '1', theme: 'theme.json', ...more });
const files = (folder: string, theme: unknown = {}, more: object = {}): PluginFiles => ({
  folder,
  manifest: manifest(folder, more),
  theme: typeof theme === 'string' ? theme : JSON.stringify(theme)
});
const problem = (p: PluginFiles) => {
  const c = readChoice(p);
  return c && 'problem' in c ? c.problem : c;
};
const lightWith = (name: string, value: unknown) => problem(files('x', { light: { [name]: value } }));

describe('reading a theme', () => {
  it('gives its name and its values for light and dark', () => {
    const theme = { light: { '--bg': '#FFF', '--hover': '#0000000e', '--fs-body': '15.5px' }, dark: { '--font-ui': "'Segoe UI', Inter, sans-serif" } };
    expect(readChoice(files('my-theme', theme, { name: ' My theme ' }))).toEqual({
      name: 'My theme', folder: 'my-theme', theme: { id: 'my-theme', ...theme }
    });
  });

  it('light or dark may be left out', () => {
    expect(readChoice(files('x', { dark: { '--bg': '#000000' } }))).toMatchObject({ theme: { id: 'x', light: {}, dark: { '--bg': '#000000' } } });
  });

  it.each([
    ['--info-bg', '#ffffff'], ['--danger', '#ffffff'], ['--pet-body', '#ffffff'], ['--bar-h', '10px'], ['display', 'none'], ['__proto__x', '#ffffff']
  ])('%s is not for a theme to set', (name, value) => {
    expect(lightWith(name, value)).toBe(`theme.json: a theme cannot set ${name}`);
  });

  it.each([
    'red', '#12345', 'url(https://example.com/x)', 'var(--text)', '#fff;display:none', '#fff\n', ' #fff', '', 1, null, ['#fff']
  ])('%j is no colour', (value) => {
    expect(lightWith('--bg', value)).toMatch(/^theme\.json: --bg in "light" must be a hex colour/);
  });

  it.each(["'Segoe UI", 'a; color: red', 'url(x)', 'x,', '', "'a\"", 'a) b', '1st'])('%j is no list of fonts', (value) => {
    expect(lightWith('--font-ui', value)).toMatch(/^theme\.json: --font-ui in "light" must be font names/);
  });

  it.each(['15', '9px', '41px', '100px', '1em', 'calc(10px)', '-12px'])('%j is no text size', (value) => {
    expect(lightWith('--fs-body', value)).toMatch(/^theme\.json: --fs-body in "light" must be a size from 10px to 40px/);
  });

  it('one bad entry refuses the whole theme, also in the set that is not shown now', () => {
    expect(problem(files('x', { light: { '--bg': '#ffffff' }, dark: { '--bg': 'black' } }))).toMatch(/--bg in "dark"/);
  });

  it.each<[string, PluginFiles, RegExp]>([
    ['no manifest', { folder: 'x', manifest: null, theme: '{}' }, /^manifest\.json is missing/],
    ['no theme.json', { folder: 'x', manifest: manifest('x'), theme: null }, /^theme\.json is missing/],
    ['broken JSON', files('x', '{ "light": '), /^theme\.json is not valid JSON/],
    ['a list', files('x', '[]'), /^theme\.json must hold/],
    ['a set that is a list', files('x', { light: ['#fff'] }), /"light" must hold/],
    ['a misspelled set', files('x', { ligth: {} }), /holds "light" and "dark", not "ligth"/],
    ['another id than the folder', files('x', {}, { id: 'y' }), /must be the name of the folder \(x\)/],
    ['a folder name with spaces', files('My Theme'), /must be the name of the folder \(My Theme\), in a-z/],
    ['a later format', files('x', {}, { apiVersion: 1 }), /"apiVersion": 0/],
    ['another file', files('x', {}, { theme: '../y/theme.json' }), /"theme" must be "theme\.json"/],
    ['a plugin that is no theme', files('x', {}, { theme: undefined }), /"theme" must be "theme\.json"/]
  ])('%s: says what is wrong', (_name, p, message) => {
    expect(problem(p)).toMatch(message);
  });

  it('the example themes in docs/themes/ can be used', () => {
    const raw = import.meta.glob<string>('../docs/themes/*/*.json', { eager: true, query: '?raw', import: 'default' });
    const folders = [...new Set(Object.keys(raw).map((path) => path.split('/').at(-2)!))];
    expect(folders.length).toBeGreaterThan(0);
    for (const folder of folders) {
      const at = (file: string) => raw[`../docs/themes/${folder}/${file}`] ?? null;
      expect(readChoice({ folder, manifest: at('manifest.json'), theme: at('theme.json') })).toHaveProperty('theme');
    }
  });

  it('the guide names what a theme can set, and nothing else', () => {
    const rows = guide.split('\n').filter((line) => line.startsWith('| `--')).map((line) => line.split('|')[1]);
    expect(rows.join().match(/--[a-z-]+/g)!.sort()).toEqual([...TOKENS.keys()].sort());
  });

});

describe('the list of themes', () => {
  let top: HTMLElement;
  let page: HTMLElement;
  const rows = () => [...top.querySelectorAll<HTMLElement>('[role=option]')];
  const row = (title: string) => rows().find((r) => r.querySelector('.cmdmenu-title')!.textContent === title)!;
  const checked = () => rows().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.querySelector('.cmdmenu-title')!.textContent);
  const bg = () => page.style.getPropertyValue('--bg');

  const start = (theme: Theme | null = null) => initTheme([page], theme);

  beforeEach(() => {
    vi.clearAllMocks();
    top = document.createElement('div');
    page = document.createElement('main');
    document.body.replaceChildren(top, page);
    mountInfobar(top, document.createElement('div'), () => {});
    start();
    vi.mocked(listPlugins).mockResolvedValue([
      files('paper', { light: { '--bg': '#faf5e9' } }, { name: 'Paper' }),
      files('snip', { light: { '--bg': '#fdfcff' } }, { name: 'Snip' })
    ]);
  });

  it('shows Default and every theme, and a pick applies at once and leaves the list open', async () => {
    await openThemes();
    expect(rows().map((r) => r.textContent)).toEqual(['✓Default', 'Paper', 'Snip', 'Open Themes Folder']);
    row('Paper').click();
    expect(bg()).toBe('#faf5e9');
    expect(checked()).toEqual(['Paper']);
    row('Snip').click();
    expect(bg()).toBe('#fdfcff');
    row('Default').click();
    expect(bg()).toBe('');
    expect(checked()).toEqual(['Default']);
    top.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(top.children).toHaveLength(0);
  });

  it('a theme that cannot be used stands last and says why, and the look stays', async () => {
    vi.mocked(listPlugins).mockResolvedValue([files('bad', { light: { '--info-bg': '#ffffff' } }, { name: 'Bad' }), files('paper')]);
    await openThemes();
    expect(rows().map((r) => r.textContent)).toEqual(['✓Default', 'PAPER', 'Bad (cannot be used)', 'Open Themes Folder']);
    row('Bad (cannot be used)').click();
    expect(top.textContent).toContain('Could not use the theme Bad: theme.json: a theme cannot set --info-bg');
    expect(top.querySelector('[role=listbox]')).toBeNull();
    expect(currentTheme()).toBeNull();
  });

  it('takes the place of the command menu when that is open', async () => {
    toggleCommandMenu([{ id: 'save', title: 'Save', run: () => {} }]);
    await openThemes();
    expect(rows()).toHaveLength(4);
    expect(document.activeElement).toBe(top.querySelector('input[aria-label=Theme]'));
  });

  it('opens the folder', async () => {
    await openThemes();
    row('Open Themes Folder').click();
    expect(openPluginsFolder).toHaveBeenCalledTimes(1);
  });

  it('a folder that cannot be read is reported', async () => {
    vi.mocked(listPlugins).mockRejectedValue('Failed to read the plugins folder: denied');
    await openThemes();
    expect(top.textContent).toContain('Could not read the themes: Failed to read the plugins folder: denied');
  });

  describe('the theme in use, read again after the start', () => {
    const old: Theme = { id: 'paper', light: { '--bg': '#111111' }, dark: {} };

    it('an edited one shows its new values', async () => {
      start(old);
      await refreshTheme();
      expect(bg()).toBe('#faf5e9');
    });

    it('one that can no longer be used is reported and keeps its look', async () => {
      start(old);
      vi.mocked(listPlugins).mockResolvedValue([files('paper', '{', { name: 'Paper' })]);
      await refreshTheme();
      expect(bg()).toBe('#111111');
      expect(top.textContent).toContain('Could not use the theme Paper: theme.json is not valid JSON');
    });

    it('one whose folder is gone gives way to the default', async () => {
      start(old);
      vi.mocked(listPlugins).mockResolvedValue([]);
      await refreshTheme();
      expect(bg()).toBe('');
      expect(currentTheme()).toBeNull();
    });

    it('a folder that cannot be read leaves the look as it is', async () => {
      start(old);
      vi.mocked(listPlugins).mockRejectedValue('denied');
      await refreshTheme();
      expect(currentTheme()).toBe(old);
    });

    it('does not undo a choice made meanwhile', async () => {
      start(old);
      const reading = refreshTheme();
      setTheme(null);
      await reading;
      expect(currentTheme()).toBeNull();
    });
  });
});
