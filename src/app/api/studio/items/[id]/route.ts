import { NextResponse } from 'next/server';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';
import { jsonFromStudioError } from '@/lib/studio/http';
import { deleteStudioItem, getStudioItem } from '@/lib/studio/studioClient';
import { stripStudioItem } from '@/lib/studio/stripItem';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
  try {
    const body = await getStudioItem(userId, itemId);
    return NextResponse.json({
      ...body,
      item: stripStudioItem(body.item),
    });
  } catch (error) {
    return jsonFromStudioError(error);
  }
}

export async function DELETE(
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
  try {
    const body = await deleteStudioItem(userId, itemId);
    return NextResponse.json(body);
  } catch (error) {
    return jsonFromStudioError(error);
  }
}
