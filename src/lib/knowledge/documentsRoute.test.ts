import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getDocument } = vi.hoisted(() => ({
  getDocument: vi.fn(),
}));

vi.mock('@/lib/knowledge/dochubClient', () => ({
  getDocument,
}));

import { GET } from '@/app/api/knowledge/documents/route';

function req(url: string, userId?: string) {
  const headers = new Headers();
  if (userId) headers.set('x-user-id', userId);
  return new Request(url, { headers });
}

describe('GET /api/knowledge/documents', () => {
  beforeEach(() => {
    getDocument.mockReset();
  });

  it('returns 401 without a user', async () => {
    const res = await GET(
      req('http://localhost/itms/ai/api/knowledge/documents?path=a.md'),
    );
    expect(res.status).toBe(401);
    expect(getDocument).not.toHaveBeenCalled();
  });

  it('requires a path', async () => {
    const res = await GET(
      req('http://localhost/itms/ai/api/knowledge/documents', '1'),
    );
    expect(res.status).toBe(400);
  });

  it('proxies to Dochub /v1/documents with library and from_line', async () => {
    getDocument.mockResolvedValue({
      user_id: '1',
      document: { path: 'policy/fees.md', text: 'Fees are waived.', from_line: 12 },
    });
    const res = await GET(
      req(
        'http://localhost/itms/ai/api/knowledge/documents?path=private:policy/fees.md&from_line=12',
        '1',
      ),
    );
    expect(res.status).toBe(200);
    expect(getDocument).toHaveBeenCalledWith(
      '1',
      { path: 'policy/fees.md', fromLine: 12, maxLines: 80 },
      { library: 'private' },
    );
    const body = await res.json();
    expect(body.document.text).toBe('Fees are waived.');
  });

  it('rejects reserved studio paths', async () => {
    const res = await GET(
      req(
        'http://localhost/itms/ai/api/knowledge/documents?path=studio/item.html',
        '1',
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(getDocument).not.toHaveBeenCalled();
  });

  it('rejects path traversal', async () => {
    for (const path of ['../x', 'foo/../../bar']) {
      const res = await GET(
        req(
          `http://localhost/itms/ai/api/knowledge/documents?path=${encodeURIComponent(path)}`,
          '1',
        ),
      );
      expect(res.status).toBe(400);
    }
    expect(getDocument).not.toHaveBeenCalled();
  });

  it('rejects hidden public sfc paths', async () => {
    const byQuery = await GET(
      req(
        'http://localhost/itms/ai/api/knowledge/documents?path=sfc/wiki/index.md&library=public',
        '1',
      ),
    );
    const byPin = await GET(
      req(
        'http://localhost/itms/ai/api/knowledge/documents?path=public:sfc/wiki/index.md',
        '1',
      ),
    );
    expect(byQuery.status).toBe(400);
    expect(byPin.status).toBe(400);
    expect(getDocument).not.toHaveBeenCalled();
  });
});
