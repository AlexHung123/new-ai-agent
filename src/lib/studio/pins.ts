import {
  isKnowledgeLibrary,
  MAX_KNOWLEDGE_PINS,
  pathHasPublicSfcSegment,
  pathHasStudioSegment,
  type KnowledgeLibrary,
} from '@/lib/knowledge/library';
import { isSafeRelativePath } from '@/lib/knowledge/paths';
import type { StudioPin } from './types';

export type StudioPinError = {
  status: 400 | 429;
  error: string;
  message: string;
};

export function isReservedStudioSource(pin: {
  library: KnowledgeLibrary;
  path: string;
}): boolean {
  if (pathHasStudioSegment(pin.path)) return true;
  if (pin.library === 'public' && pathHasPublicSfcSegment(pin.path)) return true;
  return false;
}

export function validateStudioJobPins(
  pins: unknown,
): { ok: true; pins: StudioPin[] } | ({ ok: false } & StudioPinError) {
  if (!Array.isArray(pins) || pins.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'bad_request',
      message: 'Pin a Knowledge folder first.',
    };
  }
  if (pins.length > MAX_KNOWLEDGE_PINS) {
    return {
      ok: false,
      status: 400,
      error: 'bad_request',
      message: 'You can pin up to 5 folders or files.',
    };
  }

  const out: StudioPin[] = [];
  for (const item of pins) {
    if (!item || typeof item !== 'object') {
      return {
        ok: false,
        status: 400,
        error: 'bad_request',
        message: 'library must be private or public',
      };
    }
    const rec = item as Record<string, unknown>;
    if (!isKnowledgeLibrary(rec.library)) {
      return {
        ok: false,
        status: 400,
        error: 'bad_request',
        message: 'library must be private or public',
      };
    }
    if (typeof rec.path !== 'string' || !rec.path.trim()) {
      return {
        ok: false,
        status: 400,
        error: 'bad_request',
        message: 'path is required',
      };
    }
    const path = rec.path.trim().replace(/^\/+/, '').replace(/\/+$/, '');
    if (!isSafeRelativePath(path)) {
      return {
        ok: false,
        status: 400,
        error: 'bad_path',
        message: 'Invalid path',
      };
    }
    const pin: StudioPin = { library: rec.library, path };
    if (pathHasStudioSegment(path)) {
      return {
        ok: false,
        status: 400,
        error: 'bad_path',
        message: 'Studio artifacts cannot be used as sources.',
      };
    }
    if (isReservedStudioSource(pin)) {
      return {
        ok: false,
        status: 400,
        error: 'bad_path',
        message: 'Invalid path',
      };
    }
    out.push(pin);
  }
  return { ok: true, pins: out };
}
