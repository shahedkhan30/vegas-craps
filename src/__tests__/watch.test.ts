import { describe, expect, it } from 'vitest';
import { buildDemo, CHAPTERS, dwellMs, STEPS } from '../watch/demo';

describe('Tutorial', () => {
  const frames = buildDemo();

  it('replays every move through the real engine', () => {
    expect(frames).toHaveLength(STEPS.length);
  });

  it('says only what the engine did', () => {
    for (const f of frames) {
      const e = f.step.expect;
      if (!e) continue;
      const at = `step ${f.index + 1} "${f.step.title}"`;
      if (e.bankroll !== undefined) expect(f.state.bankroll, at).toBe(e.bankroll);
      if (e.point !== undefined) expect(f.state.point, at).toBe(e.point);
      if (e.shooter !== undefined) expect(f.state.shooter, at).toBe(e.shooter);
      if (e.coach !== undefined) expect(!!f.state.coach, at).toBe(e.coach);
      if (e.net !== undefined) {
        expect(f.roll, at).not.toBeNull();
        expect(f.roll!.youNet, at).toBe(e.net);
      }
    }
  });

  it('rolls on every roll step and nowhere else', () => {
    for (const f of frames) expect(!!f.roll, `step ${f.index + 1}`).toBe(f.step.kind === 'roll');
  });

  it('plays the chapters in order and ends with nothing of Shah’s on the felt', () => {
    const chapters = STEPS.map((s) => s.chapter);
    expect([...chapters].sort((a, b) => a - b)).toEqual(chapters);
    expect(new Set(chapters).size).toBe(CHAPTERS.length);
    const last = frames[frames.length - 1].state;
    expect(last.bets.filter((b) => b.owner === 'you')).toHaveLength(0);
    expect(last.bankroll).toBe(1455);
  });

  it('makes no mistakes the coach would count', () => {
    const last = frames[frames.length - 1].state;
    expect(last.stats.mistakeCost).toBe(0);
    expect(last.stats.good).toBe(last.stats.decisions);
  });

  it('gives every step time to read, in two lines', () => {
    for (const s of STEPS) {
      expect(dwellMs(s)).toBeGreaterThanOrEqual(4000);
      expect(s.why.length, s.title).toBeLessThanOrEqual(160);
    }
  });

  it('points only at chips that are on the felt at that step', () => {
    for (const f of frames) {
      for (const spot of f.step.spots ?? []) {
        if (!('bet' in spot)) continue;
        const { owner, kind, num } = spot.bet;
        const found = f.state.bets.some((b) => b.owner === owner && b.kind === kind && (num === undefined || b.num === num));
        expect(found, `step ${f.index + 1} "${f.step.title}" ${owner} ${kind} ${num ?? ''}`).toBe(true);
      }
    }
  });

  it('teaches how to play before any chips go down', () => {
    const firstMove = STEPS.findIndex((s) => s.moves?.length);
    expect(STEPS.slice(0, firstMove).every((s) => s.chapter === 0)).toBe(true);
    expect(firstMove).toBeGreaterThanOrEqual(5);
  });
});
