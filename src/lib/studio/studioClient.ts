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
  if (!isStudioEnabled(config)) throw unavailableStudioError();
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
      throw new StudioError(
        res.status,
        typeof rec.message === 'string' ? rec.message : 'Studio request failed',
        typeof rec.error === 'string' ? rec.error : undefined,
        rec.job,
      );
    }
    return body;
  } catch (error) {
    if (error instanceof StudioError) throw error;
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
