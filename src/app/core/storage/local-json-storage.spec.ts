import { TestBed } from '@angular/core/testing';
import { LocalJsonStorage } from './local-json-storage';
import { StorageNotices } from './storage-notices';

describe('LocalJsonStorage', () => {
  const KEY = 'test_key_v1';
  let store: LocalJsonStorage;
  let data: Map<string, string>;

  beforeEach(() => {
    data = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v)
    });
    store = TestBed.inject(LocalJsonStorage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('round-trips values through the parser', () => {
    store.write(KEY, { a: 1 });
    expect(store.read(KEY, (r) => r as { a: number }, () => ({ a: 0 }))).toEqual({ a: 1 });
  });

  it('returns the fallback when missing, corrupt, or rejected by the parser', () => {
    const fb = () => 'fallback';
    expect(store.read(KEY, () => 'x', fb)).toBe('fallback');
    data.set(KEY, '{not json');
    expect(store.read(KEY, () => 'x', fb)).toBe('fallback');
    data.set(KEY, 'null');
    expect(store.read(KEY, (r) => Object.keys(r as object).join(), fb)).toBe('fallback');
  });

  it('does not notify on a successful write', () => {
    expect(store.write(KEY, 1)).toBe(true);
    expect(TestBed.inject(StorageNotices).message()).toBeNull();
  });

  it('reports a write failure to the user instead of throwing', () => {
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('quota'); } });
    const notices = TestBed.inject(StorageNotices);
    expect(store.write(KEY, 1)).toBe(false);
    expect(notices.message()).toContain('Impossible d’enregistrer');
    notices.dismiss();
    expect(notices.message()).toBeNull();
  });
});
