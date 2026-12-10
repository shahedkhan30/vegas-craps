/** Small seeded RNG (mulberry32) so a saved game replays the same dice and tests can pin rolls. */
export function seedFrom(entropy: number): number {
  return (Math.floor(Math.abs(entropy)) ^ 0x9e3779b9) >>> 0 || 1;
}

export function nextRandom(state: number): number {
  return (state + 0x6d2b79f5) >>> 0;
}

export function rollDie(state: number): number {
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return 1 + Math.floor(r * 6);
}
