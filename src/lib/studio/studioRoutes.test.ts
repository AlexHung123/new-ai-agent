import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getStudioHealth, isStudioEnabled } = vi.hoisted(() => ({
  getStudioHealth: vi.fn(),
  isStudioEnabled: vi.fn(() => false),
}));

vi.mock('./studioClient', () => ({
  getStudioHealth,
}));

vi.mock('./config', async () => {
  const actual = await vi.importActual<typeof import('./config')>('./config');
  return {
    ...actual,
    isStudioEnabled,
    STUDIO_UNAVAILABLE_MESSAGE: actual.STUDIO_UNAVAILABLE_MESSAGE,
  };
});

import { GET as GET_HEALTH } from '@/app/api/studio/health/route';

beforeEach(() => {
  getStudioHealth.mockReset();
  isStudioEnabled.mockReset();
  isStudioEnabled.mockReturnValue(false);
});

function req(
  url: string,
  init?: RequestInit & { userId?: string | null },
): Request {
  const headers = new Headers(init?.headers);
  if (init?.userId) headers.set('x-user-id', init.userId);
  const { userId: _userId, ...rest } = init || {};
  return new Request(url, { ...rest, headers });
}

describe('studio health route', () => {
  it('GET health 401 without x-user-id', async () => {
    const res = await GET_HEALTH(req('http://localhost/itms/ai/api/studio/health'));
    expect(res.status).toBe(401);
    expect(getStudioHealth).not.toHaveBeenCalled();
  });

  it('GET health 503 when disabled and does not call Studio', async () => {
    isStudioEnabled.mockReturnValue(false);
    const res = await GET_HEALTH(
      req('http://localhost/itms/ai/api/studio/health', { userId: '1' }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ message: 'Studio is unavailable.' });
    expect(getStudioHealth).not.toHaveBeenCalled();
  });
});
