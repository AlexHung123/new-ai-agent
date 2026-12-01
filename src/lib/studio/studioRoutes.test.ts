import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getStudioHealth,
  isStudioEnabled,
  createStudioJobForUser,
  createStudioJob,
  getStudioJob,
  loadStudioChat,
  getStudioChat,
  listStudioItems,
  getStudioItem,
  updateStudioItem,
  deleteStudioItem,
  getStudioItemContent,
} = vi.hoisted(() => ({
  getStudioHealth: vi.fn(),
  isStudioEnabled: vi.fn(() => false),
  createStudioJobForUser: vi.fn(),
  createStudioJob: vi.fn(),
  getStudioJob: vi.fn(),
  loadStudioChat: vi.fn(),
  getStudioChat: vi.fn(),
  listStudioItems: vi.fn(),
  getStudioItem: vi.fn(),
  updateStudioItem: vi.fn(),
  deleteStudioItem: vi.fn(),
  getStudioItemContent: vi.fn(),
}));

vi.mock('./studioClient', () => ({
  getStudioHealth,
  createStudioJob,
  getStudioJob,
  listStudioItems,
  getStudioItem,
  updateStudioItem,
  deleteStudioItem,
  getStudioItemContent,
}));

vi.mock('./createStudioJobForUser', () => ({
  createStudioJobForUser,
  loadStudioChat,
  getStudioChat,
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
import { GET as GET_JOB } from '@/app/api/studio/jobs/[id]/route';
import { GET as GET_ITEMS } from '@/app/api/studio/items/route';
import { GET as GET_ITEM, PATCH as PATCH_ITEM, DELETE as DELETE_ITEM } from '@/app/api/studio/items/[id]/route';
import { GET as GET_CONTENT } from '@/app/api/studio/items/[id]/content/route';

beforeEach(() => {
  getStudioHealth.mockReset();
  isStudioEnabled.mockReset();
  isStudioEnabled.mockReturnValue(false);
  createStudioJobForUser.mockReset();
  createStudioJob.mockReset();
  getStudioJob.mockReset();
  loadStudioChat.mockReset();
  getStudioChat.mockReset();
  listStudioItems.mockReset();
  getStudioItem.mockReset();
  updateStudioItem.mockReset();
  deleteStudioItem.mockReset();
  getStudioItemContent.mockReset();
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

  it('POST 409 includes the job payload', async () => {
    const { StudioError } = await import('./errors');
    const job = {
      id: 'job_9f2a',
      type: 'infographic',
      status: 'running',
      item_id: 'a1b2c3d4e5f6g7h8',
      chat_id: 'c1',
      created_at: '2026-11-30T00:00:00Z',
    };
    createStudioJobForUser.mockRejectedValue(
      new StudioError(
        409,
        'This Studio item is already generating.',
        'job_in_progress',
        job,
      ),
    );
    const res = await POST_JOBS(
      req('http://localhost/itms/ai/api/studio/jobs', {
        method: 'POST',
        userId: '1',
        body: JSON.stringify({
          type: 'infographic',
          chatId: 'c1',
          previousItemId: 'a1b2c3d4e5f6g7h8',
        }),
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: 'job_in_progress',
      message: 'This Studio item is already generating.',
      job,
    });
  });

  it('GET job strips dochub_file_id when the response includes an item', async () => {
    getStudioJob.mockResolvedValue({
      job: {
        id: 'job_1',
        type: 'infographic',
        status: 'succeeded',
        item_id: 'item1',
        chat_id: 'c1',
        created_at: '2026-11-30T00:00:00Z',
      },
      item: {
        id: 'item1',
        title: 't',
        dochub_file_id: 'secret',
        chat_id: 'c1',
      },
    });
    const res = await GET_JOB(
      req('http://localhost/itms/ai/api/studio/jobs/job_1', { userId: '1' }),
      { params: Promise.resolve({ id: 'job_1' }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.job.id).toBe('job_1');
    expect(body.item.id).toBe('item1');
    expect(body.item).not.toHaveProperty('dochub_file_id');
  });
});

describe('studio items routes', () => {
  it('GET items without chatId lists all items for the user', async () => {
    listStudioItems.mockResolvedValue({
      items: [
        { id: 'a', title: 'from chat 1', chat_id: 'c1' },
        { id: 'b', title: 'from chat 2', chat_id: 'c2' },
      ],
    });
    const res = await GET_ITEMS(
      req('http://localhost/itms/ai/api/studio/items', { userId: '1' }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      items: [
        { id: 'a', title: 'from chat 1', chat_id: 'c1' },
        { id: 'b', title: 'from chat 2', chat_id: 'c2' },
      ],
    });
    expect(listStudioItems).toHaveBeenCalledWith('1');
    expect(getStudioChat).not.toHaveBeenCalled();
  });

  it('GET items?all=1 lists all items even when chatId is present', async () => {
    listStudioItems.mockResolvedValue({ items: [{ id: 'a', chat_id: 'c2' }] });
    const res = await GET_ITEMS(
      req('http://localhost/itms/ai/api/studio/items?all=1&chatId=c1', {
        userId: '1',
      }),
    );
    expect(res.status).toBe(200);
    expect(listStudioItems).toHaveBeenCalledWith('1');
    expect(getStudioChat).not.toHaveBeenCalled();
  });

  it('GET items returns an empty list when the chat row is not persisted yet', async () => {
    getStudioChat.mockResolvedValue(null);
    const res = await GET_ITEMS(
      req('http://localhost/itms/ai/api/studio/items?chatId=missing', {
        userId: '1',
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [] });
    expect(listStudioItems).not.toHaveBeenCalled();
  });

  it('GET items 404 when the chat belongs to another user', async () => {
    const { StudioError } = await import('./errors');
    getStudioChat.mockRejectedValue(
      new StudioError(404, 'Chat not found.', 'not_found'),
    );
    const res = await GET_ITEMS(
      req('http://localhost/itms/ai/api/studio/items?chatId=c1', {
        userId: '1',
      }),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ message: 'Chat not found.' });
    expect(listStudioItems).not.toHaveBeenCalled();
  });

  it('GET items strips dochub_file_id even if upstream returns it', async () => {
    getStudioChat.mockResolvedValue({
      id: 'c1',
      userId: '1',
      focusMode: 'agentKnowledge',
      knowledgeFolder: 'private:notes',
    });
    listStudioItems.mockResolvedValue({
      items: [
        {
          id: 'a',
          title: 't',
          dochub_file_id: 'secret',
          chat_id: 'c1',
        },
      ],
    });
    const res = await GET_ITEMS(
      req('http://localhost/itms/ai/api/studio/items?chatId=c1', { userId: '1' }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items[0].id).toBe('a');
    expect(body.items[0]).not.toHaveProperty('dochub_file_id');
  });

  it('PATCH item renames the title', async () => {
    updateStudioItem.mockResolvedValue({
      item: { id: 'item1', title: 'Cloud native overview', pins: [] },
    });
    const res = await PATCH_ITEM(
      req('http://localhost/itms/ai/api/studio/items/item1', {
        method: 'PATCH',
        userId: '1',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Cloud native overview' }),
      }),
      { params: Promise.resolve({ id: 'item1' }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      item: { id: 'item1', title: 'Cloud native overview' },
    });
    expect(updateStudioItem).toHaveBeenCalledWith('1', 'item1', {
      title: 'Cloud native overview',
    });
  });

  it('PATCH item 400 without a title', async () => {
    const res = await PATCH_ITEM(
      req('http://localhost/itms/ai/api/studio/items/item1', {
        method: 'PATCH',
        userId: '1',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: '   ' }),
      }),
      { params: Promise.resolve({ id: 'item1' }) },
    );
    expect(res.status).toBe(400);
    expect(updateStudioItem).not.toHaveBeenCalled();
  });

  it('GET content returns html bytes', async () => {
    getStudioItemContent.mockResolvedValue({
      bytes: new TextEncoder().encode('hello'),
      contentType: 'text/html; charset=utf-8',
      headers: new Headers({
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'",
      }),
    });
    const res = await GET_CONTENT(
      req('http://localhost/itms/ai/api/studio/items/item1/content', {
        userId: '1',
      }),
      { params: Promise.resolve({ id: 'item1' }) },
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('hello');
    expect(getStudioItemContent).toHaveBeenCalledWith('1', 'item1', {
      download: false,
    });
  });

  it('GET content returns image bytes', async () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    getStudioItemContent.mockResolvedValue({
      bytes: png,
      contentType: 'image/png',
      headers: new Headers({
        'Content-Type': 'image/png',
        'X-Content-Type-Options': 'nosniff',
      }),
    });
    const res = await GET_CONTENT(
      req('http://localhost/itms/ai/api/studio/items/item1/content', {
        userId: '1',
      }),
      { params: Promise.resolve({ id: 'item1' }) },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/image\/png/);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png);
  });
});
