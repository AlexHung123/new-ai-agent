import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/knowledge/http', () => ({
  userIdFrom: (req: Request) => req.headers.get('x-user-id')?.trim() || '',
  unauthorized: () =>
    new Response(JSON.stringify({ message: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    }),
}));

import { POST } from '@/app/api/suggestions/route';

function req(body: unknown, userId?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (userId) headers.set('x-user-id', userId);
  return new Request('http://localhost/itms/ai/api/suggestions', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

describe('POST /api/suggestions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 without a user', async () => {
    const res = await POST(req({ knowledgeFolder: 'private:a.md' }));
    expect(res.status).toBe(401);
  });

  it('returns pin-scoped questions without calling an LLM', async () => {
    const res = await POST(
      req(
        {
          knowledgeFolder: 'private:policy/fees.md',
          locale: 'zh-Hant',
          chatHistory: [{ role: 'user', content: '費用怎麼算？' }],
        },
        '1',
      ),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.suggestions)).toBe(true);
    expect(body.suggestions[0]).toMatch(/^Summarise the key points/);
    expect(
      body.suggestions.some((item: string) => item.includes('last question')),
    ).toBe(true);
    expect(JSON.stringify(body.suggestions)).not.toMatch(/總結|剛才的問題/);
  });

  it('returns an empty list when no pins are provided', async () => {
    const res = await POST(req({ chatHistory: [] }, '1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ suggestions: [] });
  });
});
