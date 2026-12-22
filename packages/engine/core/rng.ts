/** Bộ sinh số ngẫu nhiên có hạt giống (mulberry32): cùng hạt giống cho cùng chuỗi số trong [0, 1). */
export function createRng(seed: number): () => number {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("Hạt giống phải là số nguyên 32 bit không âm");
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 0x100000000;
  };
}
