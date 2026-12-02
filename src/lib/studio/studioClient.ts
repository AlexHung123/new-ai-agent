import {
  getStudioConfig,
  isStudioEnabled,
} from './config';
import { StudioError, unavailableStudioError } from './errors';
import { stripStudioItem, stripStudioItemsPayload } from './stripItem';
import type {
  StudioConfig,
  StudioItem,
  StudioJob,
  StudioPin,
} from './types';

export type StudioClientDeps = {
  fetch?: typeof fetch;
  config?: StudioConfig;
};

export type CreateStudioJobRequest = {
  type: string;
  title?: string;
  instruction?: string;
  pins: StudioPin[];
  previousItemId?: string;
  chatId: string;
};

function depsOf(deps?: StudioClientDeps): {
  fetch: typeof fetch;
  config: StudioConfig;
} {
  return {
    fetch: deps?.fetch ?? fetch,
    config: deps?.config ?? getStudioConfig(),
  };
}


const STUDIO_DEBUG_PREFIX = '[studio-debug]';
const STUDIO_DEBUG_MESSAGE_MAX = 240;

function shortStudioDebugMessage(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Error) return value.message.slice(0, STUDIO_DEBUG_MESSAGE_MAX);
  if (typeof value === 'string') return value.slice(0, STUDIO_DEBUG_MESSAGE_MAX);
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    const job =
      rec.job && typeof rec.job === 'object'
        ? (rec.job as Record<string, unknown>)
        : null;
    const parts = [
      typeof rec.message === 'string' ? rec.message : '',
      typeof rec.error === 'string' ? rec.error : '',
      typeof job?.id === 'string' ? `job=${job.id}` : '',
      typeof job?.status === 'string' ? `status=${job.status}` : '',
    ].filter(Boolean);
    if (parts.length) return parts.join(' ').slice(0, STUDIO_DEBUG_MESSAGE_MAX);
    try {
      return JSON.stringify(value).slice(0, STUDIO_DEBUG_MESSAGE_MAX);
    } catch {
      return '';
    }
  }
  return String(value).slice(0, STUDIO_DEBUG_MESSAGE_MAX);
}

function pinsFromRequestBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== 'string') return undefined;
  try {
    const parsed = JSON.parse(body) as { pins?: unknown };
    return Array.isArray(parsed.pins) ? parsed.pins : undefined;
  } catch {
    return undefined;
  }
}

const STUDIO_DEBUG_REDACTED_KEYS = new Set([
  'authorization',
  'cookie',
  'headers',
  'token',
  'cookies',
]);

export function logStudioDebug(fields: Record<string, unknown>): void {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (STUDIO_DEBUG_REDACTED_KEYS.has(key.toLowerCase())) continue;
    safe[key] = value;
  }
  console.info(STUDIO_DEBUG_PREFIX, safe);
}

function isCreateStudioJobRequest(path: string, method: string): boolean {
  return path === '/v1/studio/jobs' && method.toUpperCase() === 'POST';
}

function userHeaders(userId: string, extra?: Record<string, string>): Headers {
  const headers = new Headers(extra);
  headers.set('X-User-Id', userId);
  headers.delete('Authorization');
  return headers;
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

async function send(
  userId: string | null,
  path: string,
  init: RequestInit,
  timeoutMs: number,
  deps?: StudioClientDeps,
): Promise<unknown> {
  const { fetch: doFetch, config } = depsOf(deps);
  const method = (init.method || 'GET').toUpperCase();
  const debugCreate = isCreateStudioJobRequest(path, method);
  const logCreate = (fields: Record<string, unknown>) => {
    if (!debugCreate) return;
    logStudioDebug({
      baseUrl: config.baseUrl,
      userId: userId ?? null,
      pins: pinsFromRequestBody(init.body),
      path,
      ...fields,
    });
  };
  if (!isStudioEnabled(config)) {
    logCreate({ status: 503, message: 'Studio is unavailable.' });
    throw unavailableStudioError();
  }
  const url = `${config.baseUrl}${path}`;
  const headers = userId
    ? userHeaders(
        userId,
        init.headers
          ? Object.fromEntries(new Headers(init.headers).entries())
          : undefined,
      )
    : new Headers(init.headers);
  headers.delete('Authorization');
  try {
    const res = await doFetch(url, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    });
    const body = await readJson(res);
    if (res.status >= 400) {
      const rec =
        body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
      const message =
        typeof rec.message === 'string' ? rec.message : 'Studio request failed';
      logCreate({ status: res.status, message: shortStudioDebugMessage(rec || message) });
      throw new StudioError(
        res.status,
        message,
        typeof rec.error === 'string' ? rec.error : undefined,
        rec.job,
      );
    }
    logCreate({ status: res.status, message: shortStudioDebugMessage(body) });
    return body;
  } catch (error) {
    if (error instanceof StudioError) throw error;
    logCreate({
      status: null,
      message: shortStudioDebugMessage(error) || 'Studio is unavailable.',
    });
    throw unavailableStudioError();
  }
}

export async function createStudioJob(
  userId: string,
  body: CreateStudioJobRequest,
  deps?: StudioClientDeps,
): Promise<{ job: StudioJob }> {
  const { config } = depsOf(deps);
  return send(
    userId,
    '/v1/studio/jobs',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    config.timeoutMs,
    deps,
  ) as Promise<{ job: StudioJob }>;
}

export async function getStudioJob(
  userId: string,
  id: string,
  deps?: StudioClientDeps,
): Promise<{ job: StudioJob; item?: unknown }> {
  const { config } = depsOf(deps);
  const body = await send(
    userId,
    `/v1/studio/jobs/${encodeURIComponent(id)}`,
    { method: 'GET' },
    config.timeoutMs,
    deps,
  );
  return stripStudioItemsPayload(body) as { job: StudioJob; item?: unknown };
}

export async function listStudioItems(
  userId: string,
  chatId?: string,
  deps?: StudioClientDeps,
): Promise<{ items: StudioItem[] }> {
  const { config } = depsOf(deps);
  const qs = new URLSearchParams();
  const trimmed = chatId?.trim() ?? '';
  if (trimmed) qs.set('chatId', trimmed);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const body = await send(
    userId,
    `/v1/studio/items${suffix}`,
    { method: 'GET' },
    config.timeoutMs,
    deps,
  );
  return stripStudioItemsPayload(body) as { items: StudioItem[] };
}

export async function getStudioItem(
  userId: string,
  id: string,
  deps?: StudioClientDeps,
): Promise<{ item: StudioItem }> {
  const { config } = depsOf(deps);
  const body = await send(
    userId,
    `/v1/studio/items/${encodeURIComponent(id)}`,
    { method: 'GET' },
    config.timeoutMs,
    deps,
  );
  const rec = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (rec.item) {
    return { item: stripStudioItem(rec.item) as StudioItem };
  }
  return { item: stripStudioItem(body) as StudioItem };
}

export async function updateStudioItem(
  userId: string,
  id: string,
  body: { title: string },
  deps?: StudioClientDeps,
): Promise<{ item: StudioItem }> {
  const { config } = depsOf(deps);
  const payload = await send(
    userId,
    `/v1/studio/items/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    config.timeoutMs,
    deps,
  );
  const rec = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  if (rec.item) {
    return { item: stripStudioItem(rec.item) as StudioItem };
  }
  return { item: stripStudioItem(payload) as StudioItem };
}

export async function deleteStudioItem(
  userId: string,
  id: string,
  deps?: StudioClientDeps,
): Promise<{ ok: true; id: string }> {
  const { config } = depsOf(deps);
  return send(
    userId,
    `/v1/studio/items/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    config.timeoutMs,
    deps,
  ) as Promise<{ ok: true; id: string }>;
}

export async function getStudioHealth(
  deps?: StudioClientDeps,
): Promise<{ ok: boolean; service: string }> {
  const { config } = depsOf(deps);
  return send(
    null,
    '/health',
    { method: 'GET' },
    config.timeoutMs,
    deps,
  ) as Promise<{ ok: boolean; service: string }>;
}

export async function getStudioItemContent(
  userId: string,
  id: string,
  opts?: { download?: boolean; export?: string; file?: string },
  deps?: StudioClientDeps,
): Promise<{ bytes: Uint8Array; contentType: string; headers: Headers }> {
  const { fetch: doFetch, config } = depsOf(deps);
  if (!isStudioEnabled(config)) throw unavailableStudioError();
  const params = new URLSearchParams();
  if (opts?.download) params.set('download', '1');
  if (opts?.export) params.set('export', opts.export);
  if (opts?.file) params.set('file', opts.file);
  const qs = params.toString() ? `?${params.toString()}` : '';
  try {
    const res = await doFetch(
      `${config.baseUrl}/v1/studio/items/${encodeURIComponent(id)}/content${qs}`,
      {
        method: 'GET',
        headers: userHeaders(userId),
        signal: AbortSignal.timeout(config.timeoutMs),
      },
    );
    if (res.status >= 400) {
      const body = await readJson(res);
      const rec =
        body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
      throw new StudioError(
        res.status,
        typeof rec.message === 'string' ? rec.message : 'file not found',
        typeof rec.error === 'string' ? rec.error : undefined,
      );
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    return {
      bytes: buf,
      contentType: res.headers.get('content-type') || 'application/octet-stream',
      headers: res.headers,
    };
  } catch (error) {
    if (error instanceof StudioError) throw error;
    throw unavailableStudioError();
  }
}
