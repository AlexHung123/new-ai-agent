import { describe, expect, it } from 'vitest';
import { isStudioItemStale, samePinSet } from './stale';
import type { StudioItem } from './types';

const item = (pins: StudioItem['pins'], status: StudioItem['status'] = 'succeeded'): StudioItem => ({
  id: 'item-1',
  type: 'infographic',
  title: 'Fees',
  status,
  chat_id: 'c'.repeat(40),
  source_count: pins.length,
  pins,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
});

describe('studio stale pins', () => {
  it('treats the same pin set as current', () => {
    const pins = [{ library: 'private' as const, path: 'policy' }];
    expect(samePinSet(pins, [{ library: 'private', path: 'policy' }])).toBe(true);
    expect(isStudioItemStale(item(pins), pins)).toBe(false);
  });

  it('marks a succeeded artifact stale when checked sources change', () => {
    expect(
      isStudioItemStale(item([{ library: 'private', path: 'policy' }]), [
        { library: 'private', path: 'notes/a.md' },
      ]),
    ).toBe(true);
  });

  it('does not mark failed or running jobs stale', () => {
    expect(
      isStudioItemStale(
        item([{ library: 'private', path: 'policy' }], 'failed'),
        [{ library: 'public', path: 'spr' }],
      ),
    ).toBe(false);
  });
});
