import { describe, expect, it, vi } from 'vitest';
import type { KnowledgeTreeNode } from './types';
import {
  PUBLIC_DELETE_FORBIDDEN_MESSAGE,
  canDeleteKnowledgeNode,
  deleteConfirmCopy,
  deleteKnowledgeNode,
  knowledgeDeleteRequest,
} from './deleteNode';

const registeredFile: KnowledgeTreeNode = {
  type: 'file',
  name: 'report.pdf',
  path: 'contracts/2024/report.pdf',
  file: {
    id: 'a1b2c3',
    original_filename: 'report.pdf',
    inbox_relpath: 'contracts/2024/report.pdf',
    markdown_relpath: 'contracts/2024/report.md',
    size_bytes: 16,
  },
};

const unregisteredFile: KnowledgeTreeNode = {
  type: 'file',
  name: 'draft.pdf',
  path: 'contracts/2024/draft.pdf',
};

const folder: KnowledgeTreeNode = {
  type: 'dir',
  name: '2024',
  path: 'contracts/2024',
  children: [],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('deleteConfirmCopy', () => {
  it('names a file and says the delete cannot be undone', () => {
    expect(deleteConfirmCopy(registeredFile)).toBe(
      'Delete report.pdf? This cannot be undone.',
    );
  });

  it('names a folder and says the whole subtree will be deleted', () => {
    expect(deleteConfirmCopy(folder)).toBe(
      'Delete folder contracts/2024 and everything inside it? This cannot be undone.',
    );
  });
});

describe('knowledgeDeleteRequest', () => {
  it('deletes a registered file by id', () => {
    expect(knowledgeDeleteRequest(registeredFile, 'private')).toEqual({
      method: 'DELETE',
      url: '/itms/ai/api/knowledge/files/a1b2c3',
    });
  });

  it('deletes an unregistered file by inbox path', () => {
    expect(knowledgeDeleteRequest(unregisteredFile, 'private')).toEqual({
      method: 'POST',
      url: '/itms/ai/api/knowledge/files/delete',
      body: { path: 'contracts/2024/draft.pdf', library: 'private' },
    });
  });

  it('deletes a folder by path', () => {
    expect(knowledgeDeleteRequest(folder, 'public')).toEqual({
      method: 'POST',
      url: '/itms/ai/api/knowledge/folders/delete',
      body: { path: 'contracts/2024', library: 'public' },
    });
  });
});

describe('canDeleteKnowledgeNode', () => {
  it('hides public delete unless the user can write public', () => {
    expect(
      canDeleteKnowledgeNode({
        node: registeredFile,
        library: 'public',
        canWritePublic: false,
      }),
    ).toBe(false);
    expect(
      canDeleteKnowledgeNode({
        node: registeredFile,
        library: 'public',
        canWritePublic: true,
      }),
    ).toBe(true);
  });

  it('allows private deletes and never the library root', () => {
    expect(
      canDeleteKnowledgeNode({
        node: folder,
        library: 'private',
        canWritePublic: false,
      }),
    ).toBe(true);
    expect(
      canDeleteKnowledgeNode({
        node: { type: 'dir', name: '', path: '' },
        library: 'private',
        canWritePublic: true,
      }),
    ).toBe(false);
  });
});

describe('deleteKnowledgeNode', () => {
  it('treats HTTP 404 as success when the node is already gone', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(404, { error: 'not_found', message: 'not found' }),
    );
    const result = await deleteKnowledgeNode({
      node: registeredFile,
      library: 'private',
      headers: { Authorization: 'Bearer t' },
      fetch: fetchMock,
    });
    expect(result).toEqual({ ok: true, alreadyGone: true, result: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps 403 to the shared-library copy', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(403, { error: 'forbidden', message: 'nope' }),
    );
    const result = await deleteKnowledgeNode({
      node: folder,
      library: 'public',
      headers: {},
      fetch: fetchMock,
    });
    expect(result).toEqual({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: PUBLIC_DELETE_FORBIDDEN_MESSAGE,
    });
  });

  it('retries a file delete as a folder delete on 409 is_directory', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/files/')) {
        return jsonResponse(409, {
          error: 'is_directory',
          message: 'is a directory',
        });
      }
      return jsonResponse(200, {
        library: 'private',
        deleted: {
          path: 'contracts/2024',
          type: 'dir',
          file_ids: [],
          files: 0,
          folders: 1,
        },
        task: null,
      });
    });
    const mistakenFile: KnowledgeTreeNode = {
      type: 'file',
      name: '2024',
      path: 'contracts/2024',
      file: { ...registeredFile.file!, id: 'dir-id' },
    };
    const result = await deleteKnowledgeNode({
      node: mistakenFile,
      library: 'private',
      headers: { 'Content-Type': 'application/json' },
      fetch: fetchMock,
    });
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      '/itms/ai/api/knowledge/folders/delete',
    );
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      path: 'contracts/2024',
      library: 'private',
    });
  });

  it('retries a folder delete as a file delete on 409 is_file', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/folders/')) {
        return jsonResponse(409, { error: 'is_file', message: 'is a file' });
      }
      return jsonResponse(200, {
        library: 'private',
        deleted: {
          path: 'contracts/2024/report.pdf',
          type: 'file',
          file_ids: ['a1b2c3'],
          files: 1,
          folders: 0,
        },
        task: null,
      });
    });
    const mistakenFolder: KnowledgeTreeNode = {
      type: 'dir',
      name: 'report.pdf',
      path: 'contracts/2024/report.pdf',
      file: registeredFile.file,
    };
    const result = await deleteKnowledgeNode({
      node: mistakenFolder,
      library: 'private',
      headers: {},
      fetch: fetchMock,
    });
    expect(result.ok).toBe(true);
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      '/itms/ai/api/knowledge/files/a1b2c3',
    );
  });
});
