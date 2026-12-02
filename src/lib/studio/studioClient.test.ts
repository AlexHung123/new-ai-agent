import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStudioJob, getStudioJob, getStudioItemContent, listStudioItems } from './studioClient';
import { StudioError } from './errors';
import { stripStudioItem } from './stripItem';
import type { StudioConfig } from './types';

const config: StudioConfig = {
  enabled: true,
  baseUrl: 'http://192.168.1.56/studio',
  timeoutMs: 60_000,
  jobTimeoutMs: 900_000,
};

describe('createStudioJob', () => {
  it('treats HTTP 202 as success and sets X-User-Id without Authorization', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('http://192.168.1.56/studio/v1/studio/jobs');
      const headers = new Headers(init?.headers);
      expect(headers.get('X-User-Id')).toBe('1');
      expect(headers.get('Authorization')).toBeNull();
      return new Response(
        JSON.stringify({
          job: {
            id: 'job_1',
            type: 'infographic',
            status: 'queued',
            item_id: 'a1b2c3d4e5f6g7h8',
            chat_id: 'c1',
            created_at: '2026-11-30T00:00:00Z',
          },
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    });
    const result = await createStudioJob(
      '1',
      {
        type: 'infographic',
        chatId: 'c1',
        pins: [{ library: 'private', path: 'notes' }],
      },
      { fetch: fetchFn, config },
    );
    expect(result.job.id).toBe('job_1');
  });

  it('throws 503 without fetch when disabled', async () => {
    const fetchFn = vi.fn();
    await expect(
      createStudioJob(
        '1',
        {
          type: 'infographic',
          chatId: 'c1',
          pins: [{ library: 'private', path: 'notes' }],
        },
        { fetch: fetchFn, config: { ...config, enabled: false } },
      ),
    ).rejects.toMatchObject({ status: 503, message: 'Studio is unavailable.' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('surfaces 409 StudioError code from JSON', async () => {
    const fetchFn = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          error: 'job_in_progress',
          message: 'This Studio item is already generating.',
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      );
    });
    try {
      await createStudioJob(
        '1',
        {
          type: 'infographic',
          chatId: 'c1',
          pins: [{ library: 'private', path: 'notes' }],
        },
        { fetch: fetchFn, config },
      );
      throw new Error('expected StudioError');
    } catch (error) {
      expect(error).toBeInstanceOf(StudioError);
      expect(error).toMatchObject({
        status: 409,
        code: 'job_in_progress',
        message: 'This Studio item is already generating.',
      });
    }
  });

  it('preserves the 409 job payload on StudioError', async () => {
    const job = {
      id: 'job_9f2a',
      type: 'infographic',
      status: 'running',
      item_id: 'a1b2c3d4e5f6g7h8',
      chat_id: 'c1',
      created_at: '2026-11-30T00:00:00Z',
    };
    const fetchFn = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          error: 'job_in_progress',
          message: 'This Studio item is already generating.',
          job,
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      );
    });
    try {
      await createStudioJob(
        '1',
        {
          type: 'infographic',
          chatId: 'c1',
          pins: [{ library: 'private', path: 'notes' }],
          previousItemId: 'a1b2c3d4e5f6g7h8',
        },
        { fetch: fetchFn, config },
      );
      throw new Error('expected StudioError');
    } catch (error) {
      expect(error).toBeInstanceOf(StudioError);
      expect(error).toMatchObject({
        status: 409,
        code: 'job_in_progress',
        message: 'This Studio item is already generating.',
        job,
      });
    }
  });
});

describe('listStudioItems', () => {
  it('omits chatId to list all items for the user', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('http://192.168.1.56/studio/v1/studio/items');
      const headers = new Headers(init?.headers);
      expect(headers.get('X-User-Id')).toBe('1');
      expect(headers.get('Authorization')).toBeNull();
      return new Response(JSON.stringify({ items: [{ id: 'a', chat_id: 'c1' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await listStudioItems('1', undefined, { fetch: fetchFn, config });
    expect(result.items).toEqual([{ id: 'a', chat_id: 'c1' }]);
  });

  it('sends chatId when a per-chat filter is requested', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(
        'http://192.168.1.56/studio/v1/studio/items?chatId=c1',
      );
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    await listStudioItems('1', 'c1', { fetch: fetchFn, config });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('getStudioItemContent', () => {
  it('returns bytes and does not JSON-parse the body', async () => {
    const html = '<html><body>ok</body></html>';
    const fetchFn = vi.fn(async () => {
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'",
        },
      });
    });
    const result = await getStudioItemContent(
      '1',
      'item1',
      {},
      { fetch: fetchFn, config },
    );
    expect(new TextDecoder().decode(result.bytes)).toBe(html);
    expect(result.contentType).toMatch(/text\/html/);
  });

  it('returns image bytes and image/png content type', async () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const fetchFn = vi.fn(async () => {
      return new Response(png, {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });
    });
    const result = await getStudioItemContent(
      '1',
      'item1',
      {},
      { fetch: fetchFn, config },
    );
    expect(result.contentType).toMatch(/image\/png/);
    expect(result.bytes).toEqual(png);
  });

  it('forwards export and file query params', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      });
    });
    await getStudioItemContent(
      '1',
      'item1',
      { export: 'pdf', download: true },
      { fetch: fetchFn, config },
    );
    expect(String(fetchFn.mock.calls[0][0])).toMatch(/export=pdf/);
    expect(String(fetchFn.mock.calls[0][0])).toMatch(/download=1/);
    await getStudioItemContent(
      '1',
      'item1',
      { file: 'audio' },
      { fetch: fetchFn, config },
    );
    expect(String(fetchFn.mock.calls[1][0])).toMatch(/file=audio/);
  });
});

describe('stripStudioItem', () => {
  it('omits dochub_file_id', () => {
    expect(
      stripStudioItem({ id: 'a', dochub_file_id: 'secret', title: 't' }),
    ).toEqual({ id: 'a', title: 't' });
  });
});

describe('getStudioJob', () => {
  it('strips dochub_file_id when the job response includes an item', async () => {
    const fetchFn = vi.fn(async () => {
      return new Response(
        JSON.stringify({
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
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    const body = await getStudioJob('1', 'job_1', { fetch: fetchFn, config });
    expect(body.job.id).toBe('job_1');
    expect(body).toHaveProperty('item');
    expect((body as { item: Record<string, unknown> }).item).toEqual({
      id: 'item1',
      title: 't',
      chat_id: 'c1',
    });
    expect((body as { item: Record<string, unknown> }).item).not.toHaveProperty(
      'dochub_file_id',
    );
  });
});

describe('studio-debug logs', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs baseUrl, user, pins, path, status, and a short message when creating a job', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const fetchFn = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          job: { id: 'job_1', type: 'infographic', status: 'queued' },
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    });
    await createStudioJob(
      'user-42',
      {
        type: 'infographic',
        chatId: 'c1',
        pins: [{ library: 'private', path: 'College ID Matching on LMP V1.8.pptx' }],
      },
      { fetch: fetchFn, config },
    );
    const debugCalls = info.mock.calls.filter((call) => call[0] === '[studio-debug]');
    expect(debugCalls.length).toBeGreaterThanOrEqual(1);
    const payload = debugCalls[0][1] as Record<string, unknown>;
    expect(payload.baseUrl).toBe('http://192.168.1.56/studio');
    expect(payload.userId).toBe('user-42');
    expect(payload.path).toBe('/v1/studio/jobs');
    expect(payload.status).toBe(202);
    expect(payload.pins).toEqual([
      { library: 'private', path: 'College ID Matching on LMP V1.8.pptx' },
    ]);
    expect(String(payload.message)).toMatch(/job_1|queued/);
    expect(JSON.stringify(payload).toLowerCase()).not.toMatch(
      /authorization|cookie|bearer/,
    );
  });

  it('logs the short error when Studio returns a failure status', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const fetchFn = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          error: 'no_readable_sources',
          message: 'No readable sources under the pinned folders',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    });
    await expect(
      createStudioJob(
        '1',
        {
          type: 'infographic',
          chatId: 'c1',
          pins: [{ library: 'private', path: 'notes/a.pptx' }],
        },
        { fetch: fetchFn, config },
      ),
    ).rejects.toBeInstanceOf(StudioError);
    const payload = info.mock.calls.find((call) => call[0] === '[studio-debug]')?.[1] as
      | Record<string, unknown>
      | undefined;
    expect(payload).toMatchObject({
      baseUrl: 'http://192.168.1.56/studio',
      userId: '1',
      path: '/v1/studio/jobs',
      status: 400,
    });
    expect(String(payload?.message)).toMatch(/No readable sources/);
  });
});
