import { NextResponse } from 'next/server';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';
import { jsonFromStudioError } from '@/lib/studio/http';
import { stripStudioItemsPayload } from '@/lib/studio/stripItem';
import { getStudioJob } from '@/lib/studio/studioClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  const { id } = await context.params;
  const jobId = typeof id === 'string' ? id.trim() : '';
  if (!jobId) {
    return NextResponse.json({ message: 'job id is required' }, { status: 400 });
  }
  try {
    const body = await getStudioJob(userId, jobId);
    return NextResponse.json(stripStudioItemsPayload(body));
  } catch (error) {
    return jsonFromStudioError(error);
  }
}
