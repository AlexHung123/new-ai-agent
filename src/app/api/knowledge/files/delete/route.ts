import { deleteFileById, deleteFileByPath } from '@/lib/knowledge/dochubClient';
import {
  jsonFromUnknownError,
  unauthorized,
  userIdFrom,
} from '@/lib/knowledge/http';
import {
  parseKnowledgeLibrary,
  parseKnowledgeLibraryStrict,
} from '@/lib/knowledge/library';
import { isSafeRelativePath } from '@/lib/knowledge/paths';
import { canWritePublicLibrary } from '@/lib/knowledge/publicAccess';
import {
  isReservedStudioPath,
  reservedStudioResponse,
  resolveFilePathById,
} from '@/lib/knowledge/resolveFilePathById';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FORBIDDEN = {
  error: 'forbidden',
  message: 'You cannot change the shared library.',
};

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
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  const path = typeof rec.path === 'string' ? rec.path : '';
  if (!id && !isSafeRelativePath(path)) {
    return NextResponse.json(
      {
        error: path ? 'bad_path' : 'bad_request',
        message: 'id or path is required',
      },
      { status: 400 },
    );
  }
  const rawLibrary = rec.library ?? rec.visibility;
  if (rawLibrary != null && parseKnowledgeLibraryStrict(rawLibrary) == null) {
    return NextResponse.json(
      { message: 'library must be private or public' },
      { status: 400 },
    );
  }
  const library = parseKnowledgeLibrary(rawLibrary, 'private');
  if (library === 'public' && !canWritePublicLibrary(userId)) {
    return NextResponse.json(FORBIDDEN, { status: 403 });
  }
  if (!id && isReservedStudioPath(path)) return reservedStudioResponse();
  try {
    if (id) {
      const resolved = await resolveFilePathById(userId, id);
      if (!resolved || isReservedStudioPath(resolved.path)) {
        return reservedStudioResponse();
      }
      if (resolved.library === 'public' && !canWritePublicLibrary(userId)) {
        return NextResponse.json(FORBIDDEN, { status: 403 });
      }
      const result = await deleteFileById(userId, id);
      return NextResponse.json(result);
    }
    const result = await deleteFileByPath(userId, path, { library });
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromUnknownError(error);
  }
}
