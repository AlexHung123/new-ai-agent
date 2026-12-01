import { NextResponse } from 'next/server';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';
import { jsonFromStudioError } from '@/lib/studio/http';
import { deleteStudioItem, getStudioItem, updateStudioItem } from '@/lib/studio/studioClient';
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

export async function PATCH(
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
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 });
  }
  const rec = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const title = typeof rec.title === 'string' ? rec.title.trim() : '';
  if (!title) {
    return NextResponse.json(
      { error: 'bad_request', message: 'title is required.' },
      { status: 400 },
    );
  }
  if (title.length > 200) {
    return NextResponse.json(
      { error: 'bad_request', message: 'Title is too long.' },
      { status: 400 },
    );
  }
  try {
    const result = await updateStudioItem(userId, itemId, { title });
    return NextResponse.json({ item: stripStudioItem(result.item) });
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
