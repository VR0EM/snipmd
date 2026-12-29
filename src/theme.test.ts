import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ save: vi.fn(), measure: vi.fn() }));
vi.mock('./session', () => ({ scheduleSessionSave: m.save }));
vi.mock('./editor/registry', () => ({ getView: () => ({ requestMeasure: m.measure }) }));

const THEME = { id: 'x', light: { '--bg': '#ffeedd', '--fs-body': '18px' }, dark: { '--bg': '#112233' } };

let bar: HTMLElement;
let page: HTMLElement;
let system: { matches: boolean; change: () => void };
let theme: typeof import('./theme');

const set = (el: HTMLElement) => Object.fromEntries([...el.style].map((name) => [name, el.style.getPropertyValue(name)]));

beforeEach(async () => {
  vi.clearAllMocks();
  vi.resetModules();
  system = { matches: false, change: () => {} };
  window.matchMedia = (() => ({
    get matches() {
      return system.matches;
    },
    addEventListener: (_type: string, f: () => void) => (system.change = f)
  })) as unknown as typeof window.matchMedia;
  bar = document.createElement('header');
  page = document.createElement('main');
  theme = await import('./theme');
});

describe('theme', () => {
  it("shows the session's theme at the start, without writing the session", () => {
    theme.initTheme([bar, page], THEME);
    expect(set(bar)).toEqual(THEME.light);
    expect(set(page)).toEqual(THEME.light);
    expect(theme.currentTheme()).toBe(THEME);
    expect(m.save).not.toHaveBeenCalled();
  });

  it('follows the system between light and dark, and leaves nothing of the other set behind', () => {
    theme.initTheme([bar, page], THEME);
    system.matches = true;
    system.change();
    expect(set(page)).toEqual({ '--bg': '#112233' });
    system.matches = false;
    system.change();
    expect(set(page)).toEqual(THEME.light);
  });

  it('a chosen theme replaces the one before it, is saved at once and lets the editor measure its lines again', () => {
    theme.initTheme([bar, page], THEME);
    m.measure.mockClear();
    const next = { id: 'y', light: { '--text': '#010203' }, dark: {} };
    theme.setTheme(next);
    expect(set(page)).toEqual({ '--text': '#010203' });
    expect(theme.currentTheme()).toBe(next);
    expect(m.save).toHaveBeenCalledWith({ immediate: true });
    expect(m.measure).toHaveBeenCalled();
    theme.setTheme(null);
    expect(set(page)).toEqual({});
    expect(set(bar)).toEqual({});
  });
});
