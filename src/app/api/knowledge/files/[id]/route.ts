import { deleteFileById } from '@/lib/knowledge/dochubClient';
import {
  jsonFromUnknownError,
  unauthorized,
  userIdFrom,
} from '@/lib/knowledge/http';
import {
  isReservedStudioPath,
  reservedStudioResponse,
  resolveFilePathById,
} from '@/lib/knowledge/resolveFilePathById';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  const { id } = await context.params;
  const fileId = typeof id === 'string' ? id.trim() : '';
  if (!fileId) {
    return NextResponse.json({ message: 'file id is required' }, { status: 400 });
  }
  try {
    const resolved = await resolveFilePathById(userId, fileId);
    if (!resolved || isReservedStudioPath(resolved.path)) {
      return reservedStudioResponse();
    }
    const result = await deleteFileById(userId, fileId);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromUnknownError(error);
  }
}
