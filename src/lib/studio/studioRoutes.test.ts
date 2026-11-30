import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getStudioHealth, isStudioEnabled, createStudioJobForUser, createStudioJob } =
  vi.hoisted(() => ({
    getStudioHealth: vi.fn(),
    isStudioEnabled: vi.fn(() => false),
    createStudioJobForUser: vi.fn(),
    createStudioJob: vi.fn(),
  }));

vi.mock('./studioClient', () => ({
  getStudioHealth,
  createStudioJob,
}));

vi.mock('./createStudioJobForUser', () => ({
  createStudioJobForUser,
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
import { POST as POST_JOBS } from '@/app/api/studio/jobs/route';

beforeEach(() => {
  getStudioHealth.mockReset();
  isStudioEnabled.mockReset();
  isStudioEnabled.mockReturnValue(false);
  createStudioJobForUser.mockReset();
  createStudioJob.mockReset();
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

describe('studio jobs route', () => {
  it('POST 401 without x-user-id', async () => {
    const res = await POST_JOBS(
      req('http://localhost/itms/ai/api/studio/jobs', {
        method: 'POST',
        body: JSON.stringify({ type: 'infographic', chatId: 'c1' }),
      }),
    );
    expect(res.status).toBe(401);
    expect(createStudioJobForUser).not.toHaveBeenCalled();
  });

  it('POST returns status 202', async () => {
    createStudioJobForUser.mockResolvedValue({
      job: {
        id: 'job_1',
        type: 'infographic',
        status: 'queued',
        item_id: 'a1b2c3d4e5f6g7h8',
        chat_id: 'c1',
        created_at: '2026-11-30T00:00:00Z',
      },
    });
    const res = await POST_JOBS(
      req('http://localhost/itms/ai/api/studio/jobs', {
        method: 'POST',
        userId: '1',
        body: JSON.stringify({ type: 'infographic', chatId: 'c1' }),
      }),
    );
    expect(res.status).toBe(202);
    expect((await res.json()).job.id).toBe('job_1');
  });

  it('POST type slides 400 without calling client', async () => {
    const { StudioError } = await import('./errors');
    createStudioJobForUser.mockRejectedValue(
      new StudioError(400, 'Studio type is not available.', 'unsupported_type'),
    );
    const res = await POST_JOBS(
      req('http://localhost/itms/ai/api/studio/jobs', {
        method: 'POST',
        userId: '1',
        body: JSON.stringify({ type: 'slides', chatId: 'c1' }),
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'unsupported_type' });
    expect(createStudioJob).not.toHaveBeenCalled();
  });
});
