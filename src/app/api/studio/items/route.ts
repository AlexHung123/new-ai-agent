import { NextResponse } from 'next/server';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';
import { getStudioChat } from '@/lib/studio/createStudioJobForUser';
import { jsonFromStudioError } from '@/lib/studio/http';
import { listStudioItems } from '@/lib/studio/studioClient';
import { stripStudioItemsPayload } from '@/lib/studio/stripItem';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  const params = new URL(req.url).searchParams;
  const chatId = params.get('chatId')?.trim() || '';
  const listAll = params.get('all') === '1' || !chatId;
  try {
    if (listAll) {
      const body = await listStudioItems(userId);
      return NextResponse.json(stripStudioItemsPayload(body));
    }
    const chat = await getStudioChat(userId, chatId);
    if (!chat) {
      // Client-generated chat ids are only persisted on first message / Studio job.
      return NextResponse.json({ items: [] });
    }
    const body = await listStudioItems(userId, chatId);
    return NextResponse.json(stripStudioItemsPayload(body));
  } catch (error) {
    return jsonFromStudioError(error);
  }
}
