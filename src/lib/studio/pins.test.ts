import { describe, expect, it } from 'vitest';
import { isReservedStudioSource, validateStudioJobPins } from './pins';

describe('isReservedStudioSource', () => {
  it('rejects any studio segment', () => {
    expect(
      isReservedStudioSource({ library: 'private', path: 'studio' }),
    ).toBe(true);
    expect(
      isReservedStudioSource({ library: 'private', path: 'notes/studio/x' }),
    ).toBe(true);
  });

  it('rejects public sfc segments and allows private sfc', () => {
    expect(
      isReservedStudioSource({ library: 'public', path: 'sfc' }),
    ).toBe(true);
    expect(
      isReservedStudioSource({ library: 'public', path: 'guides/sfc/x' }),
    ).toBe(true);
    expect(
      isReservedStudioSource({ library: 'private', path: 'sfc/testing2' }),
    ).toBe(false);
  });
});

describe('validateStudioJobPins', () => {
  it('requires a non-empty pin list', () => {
    const result = validateStudioJobPins([]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.error).toBe('bad_request');
      expect(result.message).toBe('Pin a Knowledge folder first.');
    }
  });

  it('rejects public:sfc, private:studio, and ..', () => {
    expect(
      validateStudioJobPins([{ library: 'public', path: 'sfc' }]).ok,
    ).toBe(false);
    expect(
      validateStudioJobPins([{ library: 'private', path: 'studio' }]).ok,
    ).toBe(false);
    expect(
      validateStudioJobPins([{ library: 'private', path: '../x' }]).ok,
    ).toBe(false);
  });

  it('accepts private:sfc/testing2 and private:notes', () => {
    const result = validateStudioJobPins([
      { library: 'private', path: 'sfc/testing2' },
      { library: 'private', path: 'notes' },
    ]);
    expect(result.ok).toBe(true);
  });

  it('caps at 5 pins', () => {
    const pins = [1, 2, 3, 4, 5, 6].map((n) => ({
      library: 'private' as const,
      path: `n${n}`,
    }));
    const result = validateStudioJobPins(pins);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toBe('You can pin up to 5 folders or files.');
    }
  });
});
