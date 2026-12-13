import { describe, expect, it } from 'vitest';

describe('smoke', () => {
  it('se ejecuta en entorno Node', () => {
    expect(typeof process.version).toBe('string');
    expect(globalThis.window).toBeUndefined();
  });

  it('ejecuta aserciones básicas', () => {
    expect(1 + 1).toBe(2);
  });
});
