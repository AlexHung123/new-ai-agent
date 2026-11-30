import { describe, expect, it, vi } from 'vitest';
import { resolveFilePathById } from './resolveFilePathById';

describe('resolveFilePathById', () => {
  it('finds a file under studio on an unfiltered tree', async () => {
    const getTree = vi.fn(async (_userId: string, deps?: { library?: string }) => {
      if (deps?.library === 'private') {
        return {
          user_id: '1',
          library: 'private',
          tree: {
            type: 'dir',
            name: '',
            path: '',
            children: [
              {
                type: 'dir',
                name: 'studio',
                path: 'studio',
                children: [
                  {
                    type: 'file',
                    name: 'infographic.html',
                    path: 'studio/abc/infographic.html',
                    file: { id: 'studio-file-1' },
                  },
                ],
              },
            ],
          },
        };
      }
      return {
        user_id: '1',
        tree: { type: 'dir', name: '', path: '', children: [] },
      };
    });
    const found = await resolveFilePathById('1', 'studio-file-1', { getTree });
    expect(found).toEqual({
      library: 'private',
      path: 'studio/abc/infographic.html',
    });
    expect(getTree).toHaveBeenCalledWith('1', { library: 'private' });
  });

  it('throws when every library tree load fails', async () => {
    const getTree = vi.fn(async () => {
      throw new Error('dochub down');
    });
    await expect(
      resolveFilePathById('1', 'abc', { getTree }),
    ).rejects.toThrow('dochub down');
  });
});
