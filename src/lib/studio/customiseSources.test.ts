import { describe, expect, it } from 'vitest';
import type { KnowledgeTreeNode } from '@/lib/knowledge/types';
import {
  expandCustomiseSources,
  retainCustomiseSourceKeys,
} from './customiseSources';

function file(
  path: string,
  name: string,
  extra: Partial<KnowledgeTreeNode['file']> = {},
): KnowledgeTreeNode {
  return {
    type: 'file',
    name,
    path,
    file: {
      id: path,
      original_filename: name,
      inbox_relpath: path,
      markdown_relpath: path.replace(/\.[^.]+$/, '.md'),
      size_bytes: 1,
      ...extra,
    },
  };
}

describe('expandCustomiseSources', () => {
  it('expands a folder pin to child files and keeps file pins as-is', () => {
    const tree: KnowledgeTreeNode = {
      type: 'dir',
      name: '',
      path: '',
      children: [
        {
          type: 'dir',
          name: '123',
          path: '123',
          children: [
            file('123/brief.pdf', 'brief.pdf', { content_type: 'application/pdf' }),
            file('123/notes-off.md', 'notes-off.md'),
            {
              type: 'dir',
              name: 'studio',
              path: '123/studio',
              children: [file('123/studio/skip.md', 'skip.md')],
            },
          ],
        },
        {
          type: 'dir',
          name: 'notes',
          path: 'notes',
          children: [file('notes/idea.md', 'idea.md')],
        },
      ],
    };

    const sources = expandCustomiseSources(
      [
        { library: 'private', path: '123' },
        { library: 'private', path: 'notes/idea.md' },
      ],
      { private: tree },
    );

    expect(sources.map((item) => item.label)).toEqual([
      'brief.pdf',
      'notes-off.md',
      'idea.md',
    ]);
    expect(sources.map((item) => item.kind)).toEqual(['pdf', 'file', 'note']);
    expect(sources.map((item) => item.pin.path)).toEqual([
      '123/brief.pdf',
      '123/notes-off.md',
      'notes/idea.md',
    ]);
    expect(sources.some((item) => item.pin.path.includes('studio'))).toBe(false);
  });

  it('falls back to the pin path when the tree has no match', () => {
    const sources = expandCustomiseSources(
      [{ library: 'private', path: 'writing/report.pdf' }],
      { private: { type: 'dir', name: '', path: '', children: [] } },
    );
    expect(sources).toEqual([
      {
        key: 'private:writing/report.pdf',
        pin: { library: 'private', path: 'writing/report.pdf' },
        label: 'report.pdf',
        kind: 'pdf',
      },
    ]);
  });

  it('lists a structured document as one source instead of wiki children', () => {
    const tree: KnowledgeTreeNode = {
      type: 'dir',
      name: '',
      path: '',
      children: [
        {
          type: 'dir',
          name: 'Manual',
          path: 'Manual',
          wiki: true,
          children: [
            {
              type: 'dir',
              name: 'wiki',
              path: 'Manual/wiki',
              children: [file('Manual/wiki/index.md', 'index.md')],
            },
          ],
        },
      ],
    };
    const sources = expandCustomiseSources(
      [{ library: 'private', path: 'Manual' }],
      { private: tree },
    );
    expect(sources).toHaveLength(1);
    expect(sources[0].pin.path).toBe('Manual');
    expect(sources[0].label).toBe('Manual');
  });
});

describe('retainCustomiseSourceKeys', () => {
  it('keeps a confirmed subset and fills with all keys when none remain', () => {
    expect(retainCustomiseSourceKeys(['a', 'b'], ['b', 'c'])).toEqual(['b']);
    expect(retainCustomiseSourceKeys(['folder'], ['file-1', 'file-2'])).toEqual([
      'file-1',
      'file-2',
    ]);
  });
});
