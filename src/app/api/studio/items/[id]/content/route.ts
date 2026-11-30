import { NextResponse } from 'next/server';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';
import { jsonFromStudioError } from '@/lib/studio/http';
import { getStudioItemContent } from '@/lib/studio/studioClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FORWARD = [
  'Content-Type',
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'Content-Disposition',
  'Cache-Control',
] as const;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  const { id } = await context.params;
  const itemId = typeof id === 'string' ? id.trim() : '';
  if (!itemId) {
    return NextResponse.json({ message: 'item id is required' }, { status: 400 });
  }
  const download = new URL(req.url).searchParams.get('download') === '1';
  try {
    const result = await getStudioItemContent(userId, itemId, { download });
    const headers = new Headers();
    headers.set('Content-Type', result.contentType);
    headers.set('Cache-Control', 'private, no-store');
    for (const name of FORWARD) {
      const value = result.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(Buffer.from(result.bytes), { status: 200, headers });
  } catch (error) {
    return jsonFromStudioError(error);
  }
}
