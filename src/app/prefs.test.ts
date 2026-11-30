import { describe, expect, it } from 'vitest';
import { loadPrefs, PREFS_KEY, savePrefs, type Prefs } from './prefs';

function storage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

describe('prefs', () => {
  it('round-trips the theme, keycaps and the library view', () => {
    const st = storage();
    const p: Prefs = { theme: 'dark', keys: false, view: 'list', lang: 'vi' };
    savePrefs(p, st);
    expect(loadPrefs(st)).toEqual(p);
  });
  it('ignores unknown or damaged values and falls back to defaults', () => {
    const st = storage();
    st.setItem(PREFS_KEY, JSON.stringify({ theme: 'nope', keys: 'yes', view: 'tiles', lang: 'fr' }));
    const p = loadPrefs(st);
    expect(p.view).toBeUndefined();
    expect(p.lang).toBeUndefined();
    expect(p.keys).toBe(true);
    st.setItem(PREFS_KEY, '{not json');
    expect(loadPrefs(st).keys).toBe(true);
  });
});
