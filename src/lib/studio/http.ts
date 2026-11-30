import { NextResponse } from 'next/server';
import { STUDIO_UNAVAILABLE_MESSAGE } from './config';
import { StudioError } from './errors';

export function jsonFromStudioError(error: unknown): NextResponse {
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
