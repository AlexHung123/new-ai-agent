import { NextResponse } from 'next/server';
import { getDocument } from '@/lib/knowledge/dochubClient';
import {
  jsonFromUnknownError,
  unauthorized,
  userIdFrom,
} from '@/lib/knowledge/http';
import {
  parseKnowledgeLibrary,
  parseKnowledgePin,
} from '@/lib/knowledge/library';
import {
  isReservedStudioPath,
  reservedStudioResponse,
} from '@/lib/knowledge/resolveFilePathById';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  const url = new URL(req.url);
  const rawPath = (url.searchParams.get('path') || '').trim();
  if (!rawPath) {
    return NextResponse.json({ message: 'path is required' }, { status: 400 });
  }
  const pin = parseKnowledgePin(rawPath);
  const path = (pin?.path || rawPath).replace(/^\/+/, '');
  if (!path) {
    return NextResponse.json({ message: 'path is required' }, { status: 400 });
  }
  if (isReservedStudioPath(path)) return reservedStudioResponse();
  const rawLibrary =
    url.searchParams.get('library') ||
    (pin && rawPath.includes(':') ? pin.library : '');
  const library = parseKnowledgeLibrary(rawLibrary, 'private');
  const fromLineRaw = url.searchParams.get('from_line');
  const maxLinesRaw = url.searchParams.get('max_lines');
  const fromLine = fromLineRaw ? Number(fromLineRaw) : undefined;
  const maxLines = maxLinesRaw ? Number(maxLinesRaw) : undefined;
  try {
    const result = await getDocument(
      userId,
      {
        path,
        fromLine: Number.isFinite(fromLine) ? fromLine : undefined,
        maxLines: Number.isFinite(maxLines) ? maxLines : 80,
      },
      { library },
    );
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromUnknownError(error);
  }
}
