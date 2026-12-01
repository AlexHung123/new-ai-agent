import type { KnowledgeLibrary } from './library';
import type { KnowledgeDeleteResult, KnowledgeTreeNode } from './types';

export const PUBLIC_DELETE_FORBIDDEN_MESSAGE =
  'You cannot change the shared library.';

export type KnowledgeDeleteRequest = {
  method: 'DELETE' | 'POST';
  url: string;
  body?: { id?: string; path?: string; library?: KnowledgeLibrary };
};

export type DeleteKnowledgeNodeResult =
  | { ok: true; alreadyGone?: boolean; result: KnowledgeDeleteResult | null }
  | { ok: false; status: number; error?: string; message: string };

export function deleteConfirmCopy(node: KnowledgeTreeNode): string {
  if (node.type === 'dir') {
    return `Delete folder ${node.path} and everything inside it? This cannot be undone.`;
  }
  return `Delete ${node.name}? This cannot be undone.`;
}

export function canDeleteKnowledgeNode(input: {
  node: KnowledgeTreeNode;
  library: KnowledgeLibrary;
  canWritePublic: boolean;
}): boolean {
  if (!input.node.path) return false;
  if (input.library === 'public' && !input.canWritePublic) return false;
  return true;
}

export function knowledgeDeleteRequest(
  node: KnowledgeTreeNode,
  library: KnowledgeLibrary,
): KnowledgeDeleteRequest {
  if (node.type === 'dir') {
    return {
      method: 'POST',
      url: '/itms/ai/api/knowledge/folders/delete',
      body: { path: node.path, library },
    };
  }
  if (node.file?.id) {
    return {
      method: 'DELETE',
      url: `/itms/ai/api/knowledge/files/${encodeURIComponent(node.file.id)}`,
    };
  }
  return {
    method: 'POST',
    url: '/itms/ai/api/knowledge/files/delete',
    body: { path: node.path, library },
  };
}

function retryRequest(
  error: string | undefined,
  node: KnowledgeTreeNode,
  library: KnowledgeLibrary,
): KnowledgeDeleteRequest | null {
  if (error === 'is_directory') {
    return {
      method: 'POST',
      url: '/itms/ai/api/knowledge/folders/delete',
      body: { path: node.path, library },
    };
  }
  if (error === 'is_file') {
    if (node.file?.id) {
      return {
        method: 'DELETE',
        url: `/itms/ai/api/knowledge/files/${encodeURIComponent(node.file.id)}`,
      };
    }
    return {
      method: 'POST',
      url: '/itms/ai/api/knowledge/files/delete',
      body: { path: node.path, library },
    };
  }
  return null;
}

async function sendDelete(
  request: KnowledgeDeleteRequest,
  headers: HeadersInit,
  doFetch: typeof fetch,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const init: RequestInit = { method: request.method, headers };
  if (request.body) {
    init.body = JSON.stringify(request.body);
  }
  const res = await doFetch(request.url, init);
  const parsed = await res.json().catch(() => ({}));
  const body =
    parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : {};
  return { status: res.status, body };
}

export async function deleteKnowledgeNode(input: {
  node: KnowledgeTreeNode;
  library: KnowledgeLibrary;
  headers: HeadersInit;
  fetch?: typeof fetch;
}): Promise<DeleteKnowledgeNodeResult> {
  const doFetch = input.fetch ?? fetch;
  let request = knowledgeDeleteRequest(input.node, input.library);
  let { status, body } = await sendDelete(request, input.headers, doFetch);

  if (status === 409) {
    const code = typeof body.error === 'string' ? body.error : undefined;
    const next = retryRequest(code, input.node, input.library);
    if (next) {
      request = next;
      ({ status, body } = await sendDelete(request, input.headers, doFetch));
    }
  }

  if (status === 404 || (status >= 200 && status < 300)) {
    if (status === 404) {
      return { ok: true, alreadyGone: true, result: null };
    }
    return { ok: true, result: body as unknown as KnowledgeDeleteResult };
  }

  const error = typeof body.error === 'string' ? body.error : undefined;
  if (status === 403) {
    return {
      ok: false,
      status,
      error,
      message: PUBLIC_DELETE_FORBIDDEN_MESSAGE,
    };
  }
  if (status === 409 && (error === 'is_directory' || error === 'is_file')) {
    return {
      ok: false,
      status,
      error,
      message:
        error === 'is_directory'
          ? 'This item is a folder.'
          : 'This item is a file.',
    };
  }
  return {
    ok: false,
    status,
    error,
    message:
      typeof body.message === 'string' ? body.message : 'Could not delete this item',
  };
}
