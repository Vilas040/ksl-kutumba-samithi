import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  loadLocalNicknames,
  saveLocalNickname,
  removeLocalNickname,
  resolveDisplayName,
} from './nicknameHelpers';

describe('nicknameHelpers', () => {
  let storage = {};

  beforeEach(() => {
    storage = {};
    globalThis.window = {
      localStorage: {
        getItem: (k) => storage[k] || null,
        setItem: (k, v) => {
          storage[k] = String(v);
        },
        removeItem: (k) => {
          delete storage[k];
        },
        clear: () => {
          storage = {};
        },
      },
      dispatchEvent: () => {},
    };
  });

  afterEach(() => {
    delete globalThis.window;
  });

  it('loads empty nicknames initially', () => {
    expect(loadLocalNicknames()).toEqual({});
  });

  it('saves and loads a nickname', () => {
    saveLocalNickname('user-1', 'Captain');
    const loaded = loadLocalNicknames();
    expect(loaded['user-1']).toBe('Captain');
  });

  it('removes a nickname cleanly', () => {
    saveLocalNickname('user-1', 'Captain');
    saveLocalNickname('user-2', 'Chinnu');
    removeLocalNickname('user-1');
    const loaded = loadLocalNicknames();
    expect(loaded['user-1']).toBeUndefined();
    expect(loaded['user-2']).toBe('Chinnu');
  });

  it('resolves display name using nickname when set', () => {
    const nicknames = { 'user-1': 'Vilu' };
    const res = resolveDisplayName('user-1', 'Vilas Rao', nicknames);
    expect(res.displayName).toBe('Vilu');
    expect(res.realName).toBe('Vilas Rao');
    expect(res.isCustom).toBe(true);

    const fallback = resolveDisplayName('user-2', 'Krithik', nicknames);
    expect(fallback.displayName).toBe('Krithik');
    expect(fallback.realName).toBe('Krithik');
    expect(fallback.isCustom).toBe(false);
  });
});
