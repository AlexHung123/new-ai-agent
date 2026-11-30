import { NextResponse } from 'next/server';
import { isStudioEnabled, STUDIO_UNAVAILABLE_MESSAGE } from '@/lib/studio/config';
import { StudioError } from '@/lib/studio/errors';
import { getStudioHealth } from '@/lib/studio/studioClient';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  if (!isStudioEnabled()) {
    return NextResponse.json(
      { message: STUDIO_UNAVAILABLE_MESSAGE },
      { status: 503 },
    );
  }
  try {
    const body = await getStudioHealth();
    return NextResponse.json(body);
  } catch (error) {
    if (error instanceof StudioError) {
      return NextResponse.json(
        { message: error.message, error: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { message: STUDIO_UNAVAILABLE_MESSAGE },
      { status: 503 },
    );
  }
}
