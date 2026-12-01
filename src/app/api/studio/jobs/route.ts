import { NextResponse } from 'next/server';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';
import { createStudioJobForUser } from '@/lib/studio/createStudioJobForUser';
import { jsonFromStudioError } from '@/lib/studio/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 });
  }
  const rec = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const chatId = typeof rec.chatId === 'string' ? rec.chatId.trim() : '';
  if (!chatId) {
    return NextResponse.json(
      { error: 'bad_request', message: 'chatId is required.' },
      { status: 400 },
    );
  }
  try {
    const result = await createStudioJobForUser({
      userId,
      chatId,
      body: {
        type: typeof rec.type === 'string' ? rec.type : '',
        title: typeof rec.title === 'string' ? rec.title : undefined,
        instruction:
          typeof rec.instruction === 'string' ? rec.instruction : undefined,
        pins: Array.isArray(rec.pins) ? (rec.pins as never) : undefined,
        previousItemId:
          typeof rec.previousItemId === 'string' ? rec.previousItemId : undefined,
        focusMode: typeof rec.focusMode === 'string' ? rec.focusMode : undefined,
      },
    });
    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    return jsonFromStudioError(error);
  }
}
