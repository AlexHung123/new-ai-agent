import { afterEach, describe, expect, it, vi } from 'vitest';
import { DochubError } from './errors';
import {
  createFolder,
  deleteFileById,
  deleteFileByPath,
  deleteFolder,
  getHealth,
  getTree,
  search,
  uploadFile,
} from './dochubClient';
import { DOCHUB_UNAVAILABLE_MESSAGE } from './config';

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const config = {
  baseUrl: 'http://dochub.test',
  timeoutMs: 1000,
  uploadTimeoutMs: 2000,
  maxUploadBytes: 1024,
  maxUserBytes: 5 * 1024 * 1024 * 1024,
  userQuotaBytes: {},
};

describe('dochubClient', () => {
  it('sets X-User-Id from the argument and never sends Authorization', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, {
        user_id: '1',
        tree: { type: 'dir', name: '', path: '', children: [] },
      }),
    );
    await getTree('1', { fetch: fetchMock, config });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.get('X-User-Id')).toBe('1');
    expect(headers.get('Authorization')).toBeNull();
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://dochub.test/v1/tree');
  });

  it('uses the userId argument even if a JSON body also names a user', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { path: 'docs' }));
    await createFolder('1', 'docs', { fetch: fetchMock, config });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(init.headers).get('X-User-Id')).toBe('1');
    expect(init.body).toBe(JSON.stringify({ path: 'docs' }));
  });

  it('treats upload HTTP 202 as success and sends file, markdown, relative_path', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body as FormData;
      expect(body.get('relative_path')).toBe('contracts/2024/report.pdf');
      expect(body.get('file')).toBeInstanceOf(File);
      expect(body.get('markdown')).toBeInstanceOf(File);
      return jsonResponse(202, {
        file: { id: 'f1' },
        task: { id: 't1', status: 'pending' },
      });
    });
    const result = await uploadFile(
      '1',
      {
        original: new Uint8Array([1, 2, 3]),
        originalName: 'report.pdf',
        originalType: 'application/pdf',
        markdown: '# Report',
        relativePath: 'contracts/2024/report.pdf',
      },
      { fetch: fetchMock, config },
    );
    expect(result.file.id).toBe('f1');
    expect(result.task.id).toBe('t1');
  });

  it('maps a fetch throw to unavailable 503', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(getTree('1', { fetch: fetchMock, config })).rejects.toMatchObject({
      status: 503,
      message: DOCHUB_UNAVAILABLE_MESSAGE,
    });
  });

  it('throws DochubError with Dochub error/message on 4xx JSON', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(404, { error: 'not_found', message: 'file not found' }),
    );
    await expect(
      search('1', { query: 'q', mode: 'search', limit: 10 }, { fetch: fetchMock, config }),
    ).rejects.toBeInstanceOf(DochubError);
  });

  it('forwards optional search path and omits it when unset', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, { user_id: '1', mode: 'search', query: 'q', results: [] }),
    );
    await search(
      '1',
      { query: 'q', mode: 'search', limit: 5, path: 'contracts/2024' },
      { fetch: fetchMock, config },
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      query: 'q',
      mode: 'search',
      limit: 5,
      path: 'contracts/2024',
    });
    fetchMock.mockClear();
    await search('1', { query: 'q', mode: 'search', limit: 5 }, { fetch: fetchMock, config });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      query: 'q',
      mode: 'search',
      limit: 5,
    });
  });

  it('forwards structured searches, intent, and rerank fields', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, { user_id: '1', mode: 'query', query: 'intent: x\nlex: OKR', results: [] }),
    );
    await search(
      '1',
      {
        mode: 'query',
        limit: 10,
        intent: 'Find the OKR note',
        searches: [
          { type: 'lex', query: 'OKR' },
          { type: 'hyde', query: 'A note about OKRs' },
        ],
        rerank: false,
        minScore: 0.2,
        candidateLimit: 20,
      },
      { fetch: fetchMock, config },
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      mode: 'query',
      limit: 10,
      searches: [
        { type: 'lex', query: 'OKR' },
        { type: 'hyde', query: 'A note about OKRs' },
      ],
      intent: 'Find the OKR note',
      rerank: false,
      minScore: 0.2,
      candidateLimit: 20,
    });
  });

  it('getHealth calls /health without X-User-Id', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, { ok: true, service: 'dochub' }),
    );
    await expect(getHealth({ fetch: fetchMock, config })).resolves.toEqual({
      ok: true,
      service: 'dochub',
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://dochub.test/health');
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('X-User-Id')).toBeNull();
  });

  it('throws unavailable when baseUrl is empty', async () => {
    await expect(
      getTree('1', {
        fetch: vi.fn(),
        config: { ...config, baseUrl: '' },
      }),
    ).rejects.toMatchObject({
      status: 503,
      message: DOCHUB_UNAVAILABLE_MESSAGE,
    });
  });

  it('DELETE file by id sends X-User-Id and no library query', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, {
        library: 'private',
        deleted: {
          path: 'contracts/2024/report.pdf',
          type: 'file',
          file_ids: ['a1b2c3'],
          files: 1,
          folders: 0,
        },
        task: { id: 't1', kind: 'reindex', status: 'pending' },
      }),
    );
    const result = await deleteFileById('alice', 'a1b2c3', {
      fetch: fetchMock,
      config,
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://dochub.test/v1/files/a1b2c3',
    );
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('DELETE');
    expect(new Headers(init.headers).get('X-User-Id')).toBe('alice');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    expect(result.deleted.file_ids).toEqual(['a1b2c3']);
    expect(result.task?.kind).toBe('reindex');
  });

  it('POST file delete by path includes library and inbox path', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, {
        library: 'private',
        deleted: {
          path: 'contracts/2024/report.pdf',
          type: 'file',
          file_ids: [],
          files: 1,
          folders: 0,
        },
        task: null,
      }),
    );
    await deleteFileByPath('alice', 'contracts/2024/report.pdf', {
      fetch: fetchMock,
      config,
      library: 'private',
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://dochub.test/v1/files/delete',
    );
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('X-User-Id')).toBe('alice');
    expect(JSON.parse(String(init.body))).toEqual({
      path: 'contracts/2024/report.pdf',
      library: 'private',
    });
  });

  it('POST folder delete is recursive and keeps the parent', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, {
        library: 'public',
        deleted: {
          path: 'contracts/2024',
          type: 'dir',
          file_ids: ['a1b2c3'],
          files: 3,
          folders: 2,
        },
        task: { id: 't2', kind: 'reindex', status: 'pending' },
      }),
    );
    const result = await deleteFolder('alice', 'contracts/2024', {
      fetch: fetchMock,
      config,
      library: 'public',
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://dochub.test/v1/folders/delete',
    );
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      path: 'contracts/2024',
      library: 'public',
    });
    expect(result.deleted.folders).toBe(2);
    expect(result.deleted.type).toBe('dir');
  });

  it('maps Dochub 403 JSON to DochubError with error code', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(403, {
        error: 'forbidden',
        message: 'You cannot change the shared library.',
      }),
    );
    await expect(
      deleteFolder('bob', 'spr', {
        fetch: fetchMock,
        config,
        library: 'public',
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: 'forbidden',
      message: 'You cannot change the shared library.',
    });
  });
});
