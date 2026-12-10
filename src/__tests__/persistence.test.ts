import { describe, expect, it } from 'vitest';
import { createInitialState, defaultSettings, gameReducer } from '../engine/gameReducer';
import { loadState, serialize, STORAGE_KEY } from '../storage/persistence';

const store = (raw: string) => {
  const m = new Map([[STORAGE_KEY, raw]]);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('saved games', () => {
  it('a save from before the rename loads with the new names, bets and winnings intact', () => {
    let s = createInitialState(7);
    s = gameReducer(s, { type: 'SETTINGS', patch: { ...defaultSettings(), friends: true } });
    const raw = serialize(s)
      .replaceAll('"justin"', '"priya"')
      .replaceAll('"ludwig"', '"maya"')
      .replaceAll('"jesse"', '"dev"')
      .replaceAll('"luna"', '"jay"');
    expect(raw).toContain('"maya"');
    const { state, status } = loadState(store(raw.replace('"priya":0', '"priya":40')), 1);
    expect(status).toBe('restored');
    expect(state.shooter).toBe(s.shooter);
    expect(state.bets.map((b) => b.owner)).toEqual(s.bets.map((b) => b.owner));
    expect(state.friendsNet.justin).toBe(40);
    expect(serialize(state)).not.toMatch(/"(priya|maya|dev|jay)"/);
  });
});
