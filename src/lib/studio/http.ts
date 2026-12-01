import { NextResponse } from 'next/server';
import { STUDIO_UNAVAILABLE_MESSAGE } from './config';
import { StudioError } from './errors';

export function jsonFromStudioError(error: unknown): NextResponse {
  if (error instanceof StudioError) {
    const body: Record<string, unknown> = {
      message: error.message,
      error: error.code,
    };
    if (error.job !== undefined) body.job = error.job;
    return NextResponse.json(body, { status: error.status });
  }
  return NextResponse.json(
    { message: STUDIO_UNAVAILABLE_MESSAGE },
    { status: 503 },
  );
}
