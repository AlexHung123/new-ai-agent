import { beforeEach, describe, expect, it, vi } from 'vitest';

const { deleteFileById, deleteFileByPath, deleteFolder, getTree, canWritePublicLibrary } =
  vi.hoisted(() => ({
    deleteFileById: vi.fn(),
    deleteFileByPath: vi.fn(),
    deleteFolder: vi.fn(),
    getTree: vi.fn(),
    canWritePublicLibrary: vi.fn(() => false),
  }));

vi.mock('@/lib/knowledge/dochubClient', () => ({
  deleteFileById,
  deleteFileByPath,
  deleteFolder,
  getTree,
}));

vi.mock('@/lib/knowledge/publicAccess', () => ({
  canWritePublicLibrary,
}));

import { DELETE as DELETE_FILE } from '@/app/api/knowledge/files/[id]/route';
import { POST as POST_FILE_DELETE } from '@/app/api/knowledge/files/delete/route';
import { POST as POST_FOLDER_DELETE } from '@/app/api/knowledge/folders/delete/route';

beforeEach(() => {
  deleteFileById.mockReset();
  deleteFileByPath.mockReset();
  deleteFolder.mockReset();
  getTree.mockReset();
  canWritePublicLibrary.mockReset();
  canWritePublicLibrary.mockReturnValue(false);
  getTree.mockImplementation(async (_userId: string, deps?: { library?: string }) => {
    if (deps?.library === 'private') {
      return {
        user_id: 'alice',
        tree: {
          type: 'dir',
          name: '',
          path: '',
          children: [
            {
              type: 'file',
              name: 'report.pdf',
              path: 'contracts/2024/report.pdf',
              file: { id: 'a1b2c3' },
            },
          ],
        },
      };
    }
    return { user_id: 'alice', tree: { type: 'dir', name: '', path: '', children: [] } };
  });
});

function req(
  url: string,
  init?: RequestInit & { userId?: string | null },
): Request {
  const headers = new Headers(init?.headers);
  if (init?.userId) headers.set('x-user-id', init.userId);
  const { userId: _userId, ...rest } = init || {};
  return new Request(url, { ...rest, headers });
}

const okFile = {
  library: 'private',
  deleted: {
    path: 'contracts/2024/report.pdf',
    type: 'file',
    file_ids: ['a1b2c3'],
    files: 1,
    folders: 0,
  },
  task: { id: 't1', kind: 'reindex', status: 'pending' },
};

const okFolder = {
  library: 'private',
  deleted: {
    path: 'contracts/2024',
    type: 'dir',
    file_ids: ['a1b2c3'],
    files: 3,
    folders: 2,
  },
  task: { id: 't2', kind: 'reindex', status: 'pending' },
};

describe('knowledge delete routes', () => {
  it('returns 401 without x-user-id', async () => {
    const res = await DELETE_FILE(
      req('http://localhost/itms/ai/api/knowledge/files/a1b2c3'),
      { params: Promise.resolve({ id: 'a1b2c3' }) },
    );
    expect(res.status).toBe(401);
    expect(deleteFileById).not.toHaveBeenCalled();
  });

  it('DELETE file by id forwards the middleware user id', async () => {
    deleteFileById.mockResolvedValue(okFile);
    const res = await DELETE_FILE(
      req('http://localhost/itms/ai/api/knowledge/files/a1b2c3', {
        method: 'DELETE',
        userId: 'alice',
      }),
      { params: Promise.resolve({ id: 'a1b2c3' }) },
    );
    expect(res.status).toBe(200);
    expect(deleteFileById).toHaveBeenCalledWith('alice', 'a1b2c3');
    expect(await res.json()).toEqual(okFile);
  });

  it('POST files/delete by path forwards library and inbox path', async () => {
    deleteFileByPath.mockResolvedValue({ ...okFile, task: null });
    const res = await POST_FILE_DELETE(
      req('http://localhost/itms/ai/api/knowledge/files/delete', {
        method: 'POST',
        userId: 'alice',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          path: 'contracts/2024/report.pdf',
          library: 'private',
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(deleteFileByPath).toHaveBeenCalledWith(
      'alice',
      'contracts/2024/report.pdf',
      { library: 'private' },
    );
  });

  it('POST files/delete with id ignores an unsafe path', async () => {
    deleteFileById.mockResolvedValue(okFile);
    const res = await POST_FILE_DELETE(
      req('http://localhost/itms/ai/api/knowledge/files/delete', {
        method: 'POST',
        userId: 'alice',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 'a1b2c3', path: '../evil.pdf' }),
      }),
    );
    expect(res.status).toBe(200);
    expect(deleteFileById).toHaveBeenCalledWith('alice', 'a1b2c3');
    expect(deleteFileByPath).not.toHaveBeenCalled();
  });

  it('POST files/delete with id uses DELETE-by-id', async () => {
    deleteFileById.mockResolvedValue(okFile);
    const res = await POST_FILE_DELETE(
      req('http://localhost/itms/ai/api/knowledge/files/delete', {
        method: 'POST',
        userId: 'alice',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 'a1b2c3', library: 'private' }),
      }),
    );
    expect(res.status).toBe(200);
    expect(deleteFileById).toHaveBeenCalledWith('alice', 'a1b2c3');
    expect(deleteFileByPath).not.toHaveBeenCalled();
  });

  it('POST folders/delete rejects the library root and traversal', async () => {
    const empty = await POST_FOLDER_DELETE(
      req('http://localhost/itms/ai/api/knowledge/folders/delete', {
        method: 'POST',
        userId: 'alice',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '', library: 'private' }),
      }),
    );
    const traversal = await POST_FOLDER_DELETE(
      req('http://localhost/itms/ai/api/knowledge/folders/delete', {
        method: 'POST',
        userId: 'alice',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '../etc', library: 'private' }),
      }),
    );
    expect(empty.status).toBe(400);
    expect(traversal.status).toBe(400);
    expect(deleteFolder).not.toHaveBeenCalled();
  });

  it('POST folders/delete forwards a nested path', async () => {
    deleteFolder.mockResolvedValue(okFolder);
    const res = await POST_FOLDER_DELETE(
      req('http://localhost/itms/ai/api/knowledge/folders/delete', {
        method: 'POST',
        userId: 'alice',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: 'contracts/2024', library: 'private' }),
      }),
    );
    expect(res.status).toBe(200);
    expect(deleteFolder).toHaveBeenCalledWith('alice', 'contracts/2024', {
      library: 'private',
    });
    expect(await res.json()).toEqual(okFolder);
  });

  it('POST files/delete by id of a public file requires a curator even if body says private', async () => {
    getTree.mockImplementation(async (_userId: string, deps?: { library?: string }) => {
      if (deps?.library === 'public') {
        return {
          user_id: 'bob',
          tree: {
            type: 'dir',
            name: '',
            path: '',
            children: [
              {
                type: 'file',
                name: 'notes.md',
                path: 'spr/notes.md',
                file: { id: 'pub-1' },
              },
            ],
          },
        };
      }
      return {
        user_id: 'bob',
        tree: { type: 'dir', name: '', path: '', children: [] },
      };
    });
    const res = await POST_FILE_DELETE(
      req('http://localhost/itms/ai/api/knowledge/files/delete', {
        method: 'POST',
        userId: 'bob',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 'pub-1', library: 'private' }),
      }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'forbidden' });
    expect(deleteFileById).not.toHaveBeenCalled();
  });

  it('rejects public deletes for non-curators', async () => {
    const fileRes = await POST_FILE_DELETE(
      req('http://localhost/itms/ai/api/knowledge/files/delete', {
        method: 'POST',
        userId: 'bob',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          path: 'spr/notes.md',
          library: 'public',
        }),
      }),
    );
    const folderRes = await POST_FOLDER_DELETE(
      req('http://localhost/itms/ai/api/knowledge/folders/delete', {
        method: 'POST',
        userId: 'bob',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: 'spr', library: 'public' }),
      }),
    );
    expect(fileRes.status).toBe(403);
    expect(await fileRes.json()).toMatchObject({
      error: 'forbidden',
      message: 'You cannot change the shared library.',
    });
    expect(folderRes.status).toBe(403);
    expect(deleteFileByPath).not.toHaveBeenCalled();
    expect(deleteFolder).not.toHaveBeenCalled();
  });

  it('allows public deletes for curators', async () => {
    canWritePublicLibrary.mockReturnValue(true);
    deleteFolder.mockResolvedValue({ ...okFolder, library: 'public' });
    const res = await POST_FOLDER_DELETE(
      req('http://localhost/itms/ai/api/knowledge/folders/delete', {
        method: 'POST',
        userId: 'admin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: 'spr', library: 'public' }),
      }),
    );
    expect(res.status).toBe(200);
    expect(deleteFolder).toHaveBeenCalledWith('admin', 'spr', {
      library: 'public',
    });
  });
});
